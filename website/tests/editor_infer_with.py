"""Exercise the actual editor worker, including the boundary with verification."""
import json
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, build_checker, run, runtime, source


CASES = ['Theory Cases', 'Formulators x, A(), B()', 'Axiom A(x) or B(x)',
         'Axiom If A(x) then contradiction', 'Axiom If B(x) then contradiction',
         'Theorem contradiction', 'Proof !checking @6']


class InferInputs(TestCase):
    def test_publication_preserves_free_and_named_inputs(self):
        for kernel in ('57', '58', '59', '60'):
            _, bundle, _ = build_checker.engine_parts(build_checker.EDITOR, kernel)
            sources = bundle['sources']
            html = ''.join(f'<script id="{tag}">{sources[module]}</script>' for tag, module in
                           [('ada-source', 'ada.py'), ('language-source', 'ada_editor_engine.py')])
            with self.subTest(kernel=kernel), runtime(html) as engine:
                for words, goal, literal in [
                    ('V(,)', 'V(a,a)', "'V[][]'"),
                    ('V(P(),Q())', 'V(P(a),Q(a))', "'V[P[]][Q[]]'"),
                    ('(x) ↦ (V(x,x))', 'V(a,a)', "ada.abstract(('x',), 'V[x][x]')"),
                ]:
                    lines = ['Theory Replacements', 'Formulators a, V(,), P(), Q()',
                             'Axiom For any F(), F(a)', 'Theorem ' + goal, 'Proof !checking @4',
                             f'Conclude by @3 with {words}: {goal}', 'QED']
                    engine.ada.notebook(printing=False, mode='console')
                    result = engine.run_document(lines, list('1234567'), seconds=0)
                    if kernel == '57' and words.startswith('V'):
                        self.assertEqual(result['rows'][-2]['status'], 'error')
                        self.assertFalse(result.get('pythonTheory'))
                    else:
                        self.assertEqual(result['rows'][-1]['status'], 'ok')
                        self.assertIn(".conclude('[F[]]:[F[a]]', " + literal + ")", result['pythonTheory'])

    def test_contradiction_by_cases(self):
        for version in build_checker.KERNELS:
            _, bundle, _ = build_checker.engine_parts(build_checker.EDITOR, version)
            sources = bundle['sources']
            html = ''.join(f'<script id="{tag}">{sources[module]}</script>' for tag, module in
                           [('ada-source','ada.py'), ('language-source','ada_editor_engine.py')])
            with self.subTest(kernel=version), runtime(html) as engine:
                ada = engine.ada
                long = 'Conclude by @3 with (t) ↦ (contradiction), x: contradiction'
                reference = run(engine, *CASES, long, 'QED')
                self.assertEqual(reference[-1]['status'], 'ok')
                for step in ('by @3 with contradiction', 'by @3 with contradiction: contradiction',
                             'by @3 with contradiction from @4, @5: contradiction',
                             'by @3: contradiction', 'contradiction by @3', '@3(contradiction)'):
                    lines = CASES + ['Conclude ' + step, 'QED']
                    result = engine.run_document(lines, list('123456789'), seconds=0)
                    rows = result['rows']
                    self.assertTrue(all(r['status'] == 'ok' for r in rows), (step, rows[-2]))
                    self.assertTrue(ada.semanticEquivalence(rows[-2]['value'], reference[-2]['value']))
                    if version in ('57', '58', '59', '60') and step == 'by @3: contradiction':
                        # Inference can supply the closed assertion directly in v57.
                        self.assertNotIn('ada.abstract(', result['pythonTheory'])
                    else:
                        self.assertIn('ada.abstract(', result['pythonTheory'])
                    exec(result['pythonTheory'], {'__name__': 'case_replay'})
                # The shorthand supplies no evidence, including when the colon is omitted.
                for step in ('by @3 with contradiction', 'by @3 with contradiction: contradiction',
                             'by @3: contradiction'):
                    self.assertEqual(run(engine, *CASES[:4], 'Conclude '+step)[-1]['status'], 'error')
                for step in ('by @3 with contradiction: A(x)', 'by @3 with contradiction from @4'):
                    self.assertEqual(run(engine, *CASES, 'Conclude '+step)[-1]['status'], 'error')
                # No individual name is available or needed.
                closed = ['Theory Closed', 'Formulators A(), B()',
                          'Axiom (For any x, A(x)) or (For any x, B(x))',
                          'Axiom (For any x, A(x)) implies contradiction',
                          'Axiom (For any x, B(x)) implies contradiction']
                step = 'Conclude by @3 with contradiction: contradiction'
                self.assertEqual(run(engine, *closed, step)[-1]['status'], 'ok')
                # u is used independently in P(u), so its value cannot be discarded.
                other = ['Theory Inputs', 'Formulators x, P()',
                         'Axiom For any R(), u, if P(u) then R(u)', 'Axiom P(x)']
                # v57 and later can bind R() directly to false and infer u from P(x).
                self.assertEqual(run(engine, *other, step)[-1]['status'], 'ok' if version in ('57', '58', '59', '60') else 'error')
                self.assertEqual(run(engine, *other[:-1], step)[-1]['status'], 'error')
                self.assertEqual(run(engine, *other, long)[-1]['status'], 'ok')

    def test_generated_case_step_round_trips(self):
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        with runtime(html) as engine:
            ada = engine.ada
            rows = run(engine, *CASES[:5])
            proof = ada.argument(name='Cases', theme='theory', dialect='original')
            refs = engine._LineRefs()
            for k in range(2, 6):
                refs[str(k)] = proof.assume(rows[k-1]['value'])
            refs.bind(['x', 'A[]', 'B[]'])
            start = len(proof._steps)
            proof.conclude(refs['3'], ada.abstract(('t',), engine._constant('false', refs)), 'x')
            for labelled in (True, False):
                if not labelled:
                    refs.clear()
                step, = engine._source_steps(proof, start, refs, None, False)
                self.assertTrue(step.endswith('(contradiction)'), step)
                self.assertEqual(run(engine, *CASES, step, 'QED')[-1]['status'], 'ok')

    def test_publication_replays_the_inferred_application(self):
        # Publication and Python downloads use the isolated language module.
        # No interactive state or search module is available in this build.
        for version in build_checker.KERNELS:
            _, bundle, _ = build_checker.engine_parts(
                ROOT / 'src/editor/ADA_Editor_v133.html', version)
            sources = bundle['sources']
            html = ''.join(f'<script id="{tag}">{sources[module]}</script>' for tag, module in
                           [('ada-source','ada.py'), ('language-source','ada_editor_engine.py')])
            with self.subTest(kernel=version), runtime(html) as engine:
                base = ['Theory Application', 'Formulators a, b, c, P(), Q()',
                        'Axiom P(a)', 'Axiom P(b)', 'Axiom For any x, if P(x) then Q(x)',
                        'Theorem Q(b)', 'Proof !checking @6']
                implicit = run(engine, *base, 'Conclude by @5: Q(b)', 'QED')
                explicit = run(engine, *base, 'Conclude by @5 with b: Q(b)', 'QED')
                self.assertEqual(implicit[-1]['status'], 'ok')
                self.assertEqual(implicit[-2]['value'], explicit[-2]['value'])
                self.assertEqual(implicit[-1]['value'], explicit[-1]['value'])
                for step in ('@5: Q(c)', '@5 with a: Q(b)'):
                    self.assertEqual(run(engine, *base, 'Conclude by '+step)[-1]['status'], 'error')

    def test_unused_middle_input_in_disjunction_elimination(self):
        html = (ROOT / 'public/editor/index.html').read_text()
        active = html.replace(source(html, 'ada-source'), source(html, 'ada-source-v57'), 1)
        _, bundle, _ = build_checker.engine_parts(build_checker.EDITOR, '57')
        sources = bundle['sources']
        verifier = ''.join(f'<script id="{tag}">{sources[module]}</script>' for tag, module in
                           [('ada-source','ada.py'), ('language-source','ada_editor_engine.py')])
        base = ['Theory Principles',
                'Axiom For any x, y, z, X(), Y(), Z(), if (X(x) or Y(y) implies Z(z)) '
                'then (X(x) implies Z(z)), (Y(y) implies Z(z))',
                'Theorem If we are given (X(x) or Y(y)) is false then X(x) is false and Y(y) is false',
                'Proof !checking @3', 'Assume we are given (X(x) or Y(y)) is false']
        target = 'X(x) is false and Y(y) is false'
        for name, build in [('editor', active), ('publication', verifier)]:
            with self.subTest(runtime=name), runtime(build) as engine:
                engine.ada.notebook(printing=False, mode='console')
                for clause in ('', ' with false for Z()', ' with y for z, false for Z()',
                               ' from (X(x) or Y(y)) is false'):
                    lines = base + ['Conclude by @2'+clause+': '+target, 'QED']
                    result = engine.run_document(lines, list('1234567'), seconds=0)
                    self.assertTrue(all(row['status'] == 'ok' for row in result['rows']),
                                    (clause, result['rows'][-2].get('message')))
                    if not clause:
                        self.assertIn('ada.N', result['pythonTheory'])
                    exec(result['pythonTheory'], {'__name__': 'interior_replay'})
                for clause in (' with true for Z()', ' from X(x) is false'):
                    step = 'Conclude by @2'+clause+': '+target
                    self.assertEqual(run(engine, *base, step)[-1]['status'], 'error')
                self.assertEqual(run(engine, *base, 'Conclude '+target+' by @2')[-1]['status'], 'ok')

    def test_v57_first_checked_match(self):
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        active = html.replace(source(html, 'ada-source'), source(html, 'ada-source-v57'), 1)
        with runtime(active) as engine:
            ada = engine.ada
            ada.notebook(printing=False, mode='console')
            proof = ada.argument()
            proof.assume('u', 'R[]', 'S[]', 'P[]', 'a', 'b', 'c')
            drop = ada.exp('[F[]][x]:[F[x]]')
            multiple = ada.exp('[x][P[x]]:[R[c]]')
            constrained = ada.exp('[x][P[x]][S[x]]:[R[c]]')
            proof.assume(drop, multiple, constrained)
            proof.assume('P[a]', 'P[b]', 'S[b]')

            # Requesting a second template or fact after success is a bug,
            # even when it would give another proof of the very same result.
            match = ada._ProofSearch._match
            def only_first(matcher, *args):
                for found in match(matcher, *args):
                    yield found
                    raise AssertionError('The checker looked past the first valid fact')
            def only_drop(matcher, target, arity, fixed):
                self.assertEqual(arity, 0)
                yield target, ()
                raise AssertionError('The checker looked for a filling after dropping')
            with patch.object(ada._ProofSearch, '_templates', only_drop):
                self.assertEqual(engine._word_match(proof, drop, (), ada.exp('[R[u]]')), ('R[u]',))
            with patch.object(ada._ProofSearch, '_match', only_first):
                self.assertEqual(engine._word_match(proof, multiple, (), ada.exp('[R[c]]')), ('a',))
            # P(a) fits structurally, but only b has both required premises.
            self.assertEqual(engine._word_match(proof, constrained, (), ada.exp('[R[c]]')), ('b',))
            self.assertEqual(engine._word_match(proof, drop, ('R[]',), ada.exp('[R[u]]')),
                             ('R[]', 'u'))
            with self.assertRaises(ValueError):
                engine._word_match(proof, constrained, (), ada.exp('[R[c]]'), ada.exp('[P[b]]'))

            partial = ['Theory Partial', 'Formulators a, b, c, P(), R(,)', 'Axiom P(a)', 'Axiom P(b)',
                       'Axiom For any x, y, if P(y) then R(x,y)', 'Theorem R(c,b)', 'Proof !checking @6']
            for value, verdict in [('c', 'ok'), ('a', 'error')]:
                step = 'Conclude by @5 with '+value+': R(c,b)'
                self.assertEqual(run(engine, *partial, step)[-1]['status'], verdict)

    def test_private_proposals_and_strict_replay(self):
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        worker = source(html, 'worker')
        script = worker[worker.index('import json,gc\nimport ada'):].split('\n  `);', 1)[0]
        for version in build_checker.KERNELS:
            active = html if version == '53' else html.replace(
                source(html, 'ada-source'), source(html, 'ada-source-v'+version), 1)
            with self.subTest(kernel=version), runtime(active) as engine, patch.object(
                    engine, '_guided_compute', side_effect=AssertionError('Unexpected search')):
                env = dict(_look_ahead=False, _proof_counts=None, _search_event=None,
                           _checking_line=None, _search_found=None)
                exec(script, env)
                def read(lines, job='expression', **extra):
                    data = dict(id=job, lines=lines, numbers=list(map(str,range(1,len(lines)+1))),
                                seconds=0, searchLines=[], proposeInputs=True)
                    if 'previous' not in extra:
                        data['imports'] = []
                    data.update(extra)
                    output = json.loads(env['check_document'](json.dumps(data)))
                    self.assertNotIn('importError',output)
                    return output

                def last(lines):
                    return read(lines)['expression']

                def infer(lines):
                    return last(lines).get('inputProposal')

                def inspect(lines):
                    return read(lines, proposeInputs='inspect')['expression'].get('inputProposal')

                # Printed inputs must retain the gaps when replayed.
                if version in ('57', '58', '59', '60'):
                    disjunction = ['Theory Cases',
                        'Axiom For any x, y, z, X(), Y(), Z(), if (X(x) or Y(y) implies Z(z)) '
                        'then (X(x) implies Z(z)), (Y(y) implies Z(z))',
                        'Theorem If we are given (X(x) or Y(y)) is false then X(x) is false and Y(y) is false',
                        'Proof !checking @3', 'Assume we are given (X(x) or Y(y)) is false']
                    goal = 'X(x) is false and Y(y) is false'
                    proposal = inspect(disjunction+['Conclude by @2: '+goal])
                    self.assertEqual(proposal, 'X(x) for X(), Y(y) for Y(), false for Z()')
                    for step in ('Conclude @2('+proposal+')', 'Conclude by @2 with '+proposal+': '+goal):
                        self.assertEqual(last(disjunction+[step])['status'], 'ok')

                # v57 checks the written step directly, so it needs no proposal.
                by_cases = CASES+['Conclude by @3: contradiction']
                self.assertEqual(last(by_cases)['status'], 'ok')
                self.assertEqual(infer(by_cases), None if version in ('57', '58', '59', '60') else 'contradiction')
                self.assertEqual(inspect(CASES+['Conclude by @3: contradiction']), 'contradiction')
                self.assertIsNone(infer(CASES+['Conclude by @3 with contradiction: contradiction']))
                self.assertIsNone(infer(CASES[:4]+['Conclude by @3: contradiction']))

                base = ['Theory Arrows','Formulators a, b, c, R(,), Q(), P(), f()',
                        'Axiom R(a,b)','Axiom R(b,a)',
                        'Axiom For any x, y, if R(x,y) then R(y,x)',
                        'Axiom For any x, P(x)',
                        'Axiom For any x, if P(x) then Q(x)',
                        'Axiom P(a)','Axiom P(b)',
                        'Axiom For any x, if P(x) then Q(c)']
                def proof(goal, step):
                    return base+['Theorem '+goal,'Proof !checking @11','Conclude by '+step]

                ambiguous = proof('Q(c)','@10: Q(c)')
                self.assertIsNone(infer(ambiguous))
                if version in ('57', '58', '59', '60'):
                    self.assertEqual(last(ambiguous)['status'], 'ok')
                    self.assertEqual(inspect(ambiguous), 'a')
                else:
                    self.assertEqual(last(ambiguous)['status'], 'error')
                direct = proof('Q(c)','@10 from P(b): Q(c)')
                with patch.object(engine, '_propose_inputs', side_effect=AssertionError('Already checked')):
                    row = last(direct)
                self.assertEqual(row['status'], 'ok')
                self.assertNotIn('inputProposal', row)
                self.assertEqual(inspect(direct), 'b')
                self.assertIsNone(inspect(proof('Q(b)','@7 with b: Q(b)')))
                self.assertIsNone(infer(proof('Q(c)','@7: Q(c)')))
                self.assertIsNone(infer(proof('Q(b)','@7 with a: Q(b)')))
                self.assertIsNone(infer(proof('Q(b)','@7 with b: Q(b)')))
                self.assertEqual(infer(proof('P(f(a))','@6: P(f(a))')), 'f(a)')
                self.assertEqual(infer(proof('If P(c) then Q(c)',
                    'specialising @7: If P(c) then Q(c)')), 'c')
                flip = proof('R(b,a)','@5: R(b,a)')
                # In v57 the first valid application already yields R(b,a).
                self.assertEqual(infer(flip), None if version in ('57', '58', '59', '60') else 'a, b')
                self.assertEqual(inspect(flip), 'a, b')
                self.assertEqual(infer(proof('Q(b)','@7')), True)
                self.assertIsNone(infer(proof('Q(b)','@7 with b')))
                partial = base+[
                    'Axiom For any x, if P(x) then Q(x) and R(x,x)',
                    'Theorem Q(b)','Proof !checking @12','Conclude by @11: Q(b)']
                self.assertIsNone(infer(partial))
                self.assertEqual(last(partial)['status'], 'error')
                self.assertEqual(infer([
                    'Theory Links','Formulators R(,)',
                    'Axiom For any x, there exists y such that R(x,y)',
                    'Theorem For any x, there exists y such that R(x,y)',
                    'Proof !checking @4','Proof','Let x be arbitrary',
                    'Conclude by @3, calling the witness p: p and R(x,p)']), 'x')

                # Only the private reply contains the proposed spelling.
                # A fresh check independently verifies the same application.
                pending = proof('Q(b)','@7: Q(b)')
                response = read(pending,'tokens-1')
                self.assertEqual(response['rows'][-1]['inputProposal'], 'b')
                self.assertEqual(response['rows'][-1]['status'], 'ok')
                self.assertNotIn('inputProposal',env['_session']['cache'].run.rows[-1])
                replay = read(pending,17,proposeInputs=False)['rows'][-1]
                self.assertEqual(replay['status'], 'ok')
                self.assertNotIn('inputProposal', replay)
                explicit = proof('Q(b)','@7 with b: Q(b)')
                checked = read(explicit,18)['rows'][-1]
                self.assertEqual(checked['status'],'ok')
                self.assertEqual(replay['value'], checked['value'])
                self.assertNotIn('inputProposal',checked)

                # A unary input may itself be a template or a bound inference.
                template = ['Theory Transport',
                    'Theorem For any a, b, F(), if a = b then F(a) = F(b)',
                    'Proof !checking @2','Proof','Assume a, b, F(), a = b',
                    'Proof','Assume P(), P(F(a))','Conclude by @5#4: P(F(b))']
                self.assertEqual(infer(template), 'P(F())' if version in ('57', '58', '59', '60') else None)
                self.assertEqual(last(template)['status'], 'ok')
                self.assertEqual(inspect(template), 'P(F())')
                symmetry = ['Theory Symmetry',
                    'Theorem For any x, y, if x = y then y = x',
                    'Proof !checking @2','Proof','Assume x, y, x = y',
                    'Proof','Assume V(), V(x)','Conclude V(x)','QED !shown x = x']
                words = infer(symmetry+['Conclude by @5#3: y = x'])
                self.assertIn('↦',words)
                self.assertEqual(last(symmetry+['Conclude by @5#3 with '+words+': y = x'])['status'],'ok')


if __name__ == '__main__':
    main()
