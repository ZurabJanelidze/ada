"""Exercise the actual proof language used for checking, previews and export."""
from contextlib import ExitStack
import json
import subprocess
from unittest import TestCase, main

from search_separation import ROOT, build_checker, run, runtime


NAMES = 'Formulators p, q, r, P(), Q(), R(), F(,), () is real'
START = ['Theory Test', NAMES, 'Proof']


def leo(command):
    return command + '\ufe01'


class ArgumentExpressions(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.engine = stack.enter_context(runtime((ROOT / 'public/editor/index.html').read_text(), kernel='60'))

    def successful(self, rows):
        self.assertEqual([r['message'] for r in rows if r['status'] != 'ok'], [])

    def test_reader_plan_keeps_authored_text_and_hidden_addresses(self):
        source = ('Theory 1 (Lists).\nAssume\n- P(p)\n- Q(q)\n-- R(r).\n'
                  'Then\n- P(p)\n- Q(q)\n-- R(r). QED.')
        script = r"""
import './public/assets/argument-parser.js';
const {rows, proofPlan} = globalThis.ADAArgumentParser(process.argv[1], [], {writer:'leo'});
const {lines, numbers} = proofPlan(rows);
console.log(JSON.stringify({lines, numbers, source:rows.map(row=>row.line.text).join('\n')}));
"""
        output = subprocess.check_output(['node', '--input-type=module', '--eval', script, source],
                                         cwd=ROOT, text=True)
        plan = json.loads(output)
        self.assertEqual(plan['source'], source)
        steps = [(n, line) for n, line in zip(plan['numbers'], plan['lines'])
                 if line.startswith(('Assume ', 'Prove '))]
        self.assertEqual(steps, [('2.1', leo('Assume P(p); (Q(q); R(r))')),
                                 ('2.2', leo('Prove P(p); (Q(q); R(r))'))])
        result = self.engine.run_document(plan['lines'], plan['numbers'], seconds=1)
        self.successful(result['rows'])
        conclusion = result['rows'][plan['numbers'].index('2.2')]
        self.assertEqual(conclusion['value'], '[P[p]][[Q[q]][R[r]]]')

    def test_nested_lists_quantifiers_and_application_commas(self):
        for text, expected in [
            ('P(p); F(p,q); (Q(q); (R(r);))', '[P[p]][F[p][q]][[Q[q]][[R[r]]]]'),
            ('P(p), if Q(q) then R(r); For any x, P(x), F(x,x)',
             '[P[p]][[Q[q]]:[R[r]]][[x]:[P[x]][F[x][x]]]'),
            ('F(p, q), [Q[q]]; P(p) ∧\ufe00 R(r)', '[F[p][q]][Q[q]][:[P[p]][R[r]]]'),
            ('it follows that P(p); clearly, Q(q); as a result R(r)', '[P[p]][Q[q]][R[r]]'),
        ]:
            with self.subTest(text=text):
                rows = run(self.engine, *START, leo('Assume '+text), leo('Conclude '+text), 'QED')
                self.successful(rows)
                self.assertEqual([r['value'] for r in rows[3:5]], [expected]*2)
        rows = run(self.engine, *START, leo('Assume alpha is real; [R[p;q]]'))
        self.assertIn('[[alpha] is real][R[p;q]]', rows[-1]['value'])

    def test_checked_deductions_and_language_export(self):
        lines = ['Theory Test', NAMES, 'Axiom For any x, if P(x) then Q(x)', 'Proof',
                 leo('Assume now P(p); P(q), R(r)'),
                 leo('Conclude we observe that Q(p) by @3 with p'),
                 leo('Conclude Q(q) from @5#2 by @3 with q'), 'QED']
        cache = self.engine.DocumentCache()
        cache.language_imports = []
        for view in [None, cache]:
            result = self.engine.run_document(lines, list(map(str, range(1, len(lines)+1))),
                                              seconds=0, cache=view)
            self.successful(result['rows'])
            self.assertEqual([r['value'] for r in result['rows'][4:7]],
                             ['[P[p]][P[q]][R[r]]', '[Q[p]]', '[Q[q]]'])
            for word in ['\ufe01', 'observe', 'now']:
                self.assertNotIn(word, result['pythonTheory'])
            exec(result['pythonTheory'], {'__name__': 'argument_replay'})

    def test_guided_search_and_explicit_result_annotation(self):
        premises = [*START, leo('Assume P(p); P(q)')]
        rows = run(self.engine, *premises, leo('Prove P(p); P(q) by using @4'), 'QED', seconds=1)
        self.successful(rows)
        self.assertEqual(rows[4]['value'], '[P[p]][P[q]]')
        lines = ['Theory Test', NAMES, 'Axiom For any x, if P(x) then Q(x), R(x)',
                 'Proof', leo('Assume P(p)')]
        rows = run(self.engine, *lines, leo('Conclude by @3 with p: Q(p); R(p)'), 'QED')
        self.successful(rows)
        self.assertEqual(rows[5]['value'], '[Q[p]][R[p]]')
        wrong = run(self.engine, *lines, leo('Conclude by @3 with p: Q(p); R(q)'))
        self.assertEqual(wrong[-1]['status'], 'error')

    def test_unfinished_or_ambiguous_steps_are_not_evidence(self):
        for text in ['P(p);', 'P(p); ; Q(q)', 'P(p),, Q(q)', 'P(p); (Q(q); R(r)',
                     'P(p) because Q(q)', 'not P(p)', 'P(p) cannot hold', 'clearly this follows']:
            with self.subTest(text=text):
                row = run(self.engine, *START, leo('Assume '+text))[-1]
                self.assertEqual(row['status'], 'error')
        for bad in ['P(p); Q(q)', 'P(p); @99', 'P(p) by @99', 'P(p); Q(q) from @4']:
            with self.subTest(bad=bad):
                row = run(self.engine, *START, leo('Assume P(p)'), leo('Conclude '+bad))[-1]
                self.assertNotEqual(row['status'], 'ok')

    def test_unmarked_grammar_does_not_change(self):
        old = 'Assume a separate phrase'
        previous = run(self.engine, *START, old)[-1]
        together = run(self.engine, *START, leo('Assume P(p); Q(q)'), old)[-1]
        self.assertEqual(together['value'], previous['value'])
        self.assertEqual(together['value'], '[a separate phrase]')

    def test_implicit_inputs_are_shared_only_in_their_scope(self):
        for text in ('P(p), Q(p)', 'P(p) and Q(p)', 'P(p); Q(p)'):
            rows = run(self.engine, 'Theory Test', 'Proof', leo('Assume '+text),
                       leo('Assume R(p)'), leo('Conclude Q(p), R(p)'), 'QED')
            self.successful(rows)
            self.assertEqual(rows[2]['value'], '[P[]][p][Q[]][P[p]][Q[p]]')
            self.assertEqual(rows[3]['value'], '[R[]][R[p]]')
        rows = run(self.engine, 'Theory Test', 'Proof', leo('Let p be arbitrary'),
                   leo('Assume P(f(p)), Q(p)'), leo('Conclude Q(p)'), 'QED')
        self.successful(rows)
        self.assertEqual(rows[3]['value'], '[P[]][f[]][Q[]][P[f[p]]][Q[p]]')
        rows = run(self.engine, 'Theory Test', 'Proof',
                   leo('Assume For any p, if P(p) then P(p)'),
                   leo('Conclude For any p, if P(p) then P(p)'), 'QED')
        self.successful(rows)
        self.assertEqual(rows[2]['value'], '[P[]][[p][P[p]]:[P[p]]]')

    def test_imported_names_are_not_redeclared(self):
        parent = dict(alias='Base', title='Base', numbers=['1','2'],
                      lines=['Theory Base', 'Formulators P()'])
        lines = ['Theory Child', 'Proof', leo('Assume P(p), Q(p)'), leo('Conclude P(p)'), 'QED']
        report = self.engine.run_document(lines, ['1','2','3','4','5'], imports=[parent], seconds=0)
        self.successful(report['rows'])
        self.assertEqual(report['rows'][2]['value'], '[p][Q[]][P[p]][Q[p]]')

    def test_leos_readings_of_quantified_inferences(self):
        for prose, explicit in [
            ('For every x, there exists y such that F(x,y)',
             'For any x, there is some y such that F(x,y)'),
            ('There exist x, y such that F(x,y)', 'There is some x, y such that F(x,y)'),
            ('There do not exist x, y such that F(x,y)', 'There does not exist x, y such that F(x,y)'),
            ('the Law of Excluded Middle holds', 'Law of Excluded Middle'),
        ]:
            with self.subTest(prose=prose):
                rows = run(self.engine, *START, leo('Assume '+prose), 'Conclude '+explicit, 'QED')
                self.successful(rows)
                self.assertEqual(rows[3]['value'], rows[4]['value'])

    def test_universal_shorthand_matches_the_explicit_statement(self):
        for shorthand in ['the following always holds: P(p) ⇔ Q(q)',
                          'the following always holds(P(p) ⇔ Q(q))',
                          '(P(p) iff Q(q)) always holds']:
            rows = run(self.engine, 'Theory Test', 'Proof', leo('Assume '+shorthand),
                       'Conclude For any p, q, P(), Q(), we have P(p) ⇔ Q(q)', 'QED')
            self.successful(rows)
            self.assertEqual(rows[2]['value'], rows[3]['value'])
        rows = run(self.engine, 'Theory Test', 'Proof', leo('Let p be arbitrary'),
                   leo('Assume (P(p) iff P(q)) always holds'),
                   'Conclude For any q, P(), we have P(p) ⇔ P(q)', 'QED')
        self.successful(rows)
        self.assertEqual(rows[3]['value'], rows[4]['value'])
        rows = run(self.engine, 'Theory Test', 'Proof',
                   leo('Assume For any p, q, if (P(p) iff P(q)) always holds then p = q'),
                   'Conclude For any p, q, if (for any P(), we have (P(p) iff P(q))) then p = q', 'QED')
        self.successful(rows)
        self.assertEqual(rows[2]['value'], rows[3]['value'])

    def test_publication_checker(self):
        for kernel in build_checker.KERNELS:
            with self.subTest(kernel=kernel):
                files = build_checker.engine_parts(build_checker.EDITOR, kernel)[1]['sources']
                checker = ''.join(f'<script id="{tag}" type="text/plain">{files[name]}</script>'
                                  for tag, name in [('ada-source', 'ada.py'),
                                                   ('language-source', 'ada_editor_engine.py')])
                with runtime(checker) as engine:
                    rows = run(engine, 'Theory Test', 'Proof', leo('Assume clearly P(p); Q(p)'),
                               leo('Conclude P(p); Q(p)'), 'QED')
                    self.successful(rows)
                    self.assertEqual(rows[2]['value'], '[P[]][p][Q[]][P[p]][Q[p]]')
                    self.assertEqual(rows[3]['value'], '[P[p]][Q[p]]')
                    row = run(engine, *START, leo('Assume x besides y'))[-1]
                    self.assertEqual(row['value'], '[x][y]' if int(kernel) >= 61 else '[x besides y]')

                    if int(kernel) >= 61:
                        rows = run(engine, 'Theory Test', 'Theorem [[P[x]]:[Q[y]]]', 'Proof',
                                   leo('Assume P[x]'), leo('Conclude Q[y]'), 'QED', 'Proof of @2 by @3')
                        self.successful(rows)
                        # Closing the proof can freshen the printed names.
                        self.assertTrue(engine.ada.semanticEquivalence(rows[3]['value'], '[P[x]]'))
                        rows = run(engine, 'Theory Test', 'Formulators P(), x',
                                   'Theorem Given P(x), we can conclude P(x)', 'Proof',
                                   'Assume P(x)', 'Conclude P(x)', 'QED', 'Proof of @3 by @4')
                        self.successful(rows)
                        self.assertEqual(rows[2]['value'], '[[P[x]]:[P[x]]]')

class ExpressionBoundaries(TestCase):
    @classmethod
    def setUpClass(cls):
        worker = runtime((ROOT / 'public/editor/index.html').read_text(), kernel='61')
        cls.engine = worker.__enter__()
        cls.addClassCleanup(worker.__exit__, None, None, None)

    def assume(self, phrase, names=NAMES):
        return run(self.engine, 'Theory Test', names, 'Proof', leo('Assume ' + phrase))[-1]

    def test_raw_assumptions_add_no_pins(self):
        for premise in ('P[x]', '[P[x]]'):
            for step in ('Conclude [Q[y]]', 'Prove Q[y]'):
                with self.subTest(premise=premise, step=step):
                    rows = run(self.engine, 'Argument', leo('Assume ' + premise), leo(step), 'QED', seconds=1)
                    self.assertEqual(rows[1]['value'], '[P[x]]')
                    self.assertEqual(rows[-1]['value'], '[[P[x]]:[Q[y]]]')
        for premise in ('P(x)', '[P[]][x][P[x]]'):
            rows = run(self.engine, 'Argument', leo('Assume ' + premise), leo('Prove Q[y]'), seconds=1)
            self.assertEqual(rows[1]['value'], '[P[]][x][P[x]]')
            self.assertEqual(rows[2]['status'], 'miss')
        self.assertEqual(self.assume('P[x]', 'Formulators P()')['value'], '[P[x]]')
        rows = run(self.engine, 'Theory', 'Axiom P[x]', 'Prove Q[y]', seconds=1)
        self.assertEqual(rows[1]['value'], '[P[x]]')
        self.assertEqual(rows[2]['status'], 'ok')

    def test_raw_mode_is_local_to_the_operand(self):
        for separator in (', ', '; ', ' and '):
            with self.subTest(separator=separator):
                rows = run(self.engine, 'Argument', leo('Assume P[x]' + separator + 'F(a,b)'),
                           leo('Assume R(z)'))
                self.assertEqual(rows[1]['value'], '[F[][]][a][b][P[x]][F[a][b]]')
                self.assertEqual(rows[2]['value'], '[R[]][z][R[z]]')
        rows = run(self.engine, 'Argument', leo('Prove [[P[x]]:[Q[y]]]'), leo('Assume R(z)'), seconds=1)
        self.assertEqual(rows[1]['status'], 'ok')
        self.assertEqual(rows[2]['value'], '[R[]][z][R[z]]')

    def test_raw_theorem_search_replays_in_notebook_and_python(self):
        goal = '[[P[x]]:[Q[y]]]'
        start = ['Theory', leo('Theorem ' + goal)]
        proof = run(self.engine, *start, 'Prove @2', seconds=1)[-1]
        self.assertEqual(proof['value'], goal)
        checked = run(self.engine, *start, *proof['proofLines'], 'Proof of @2 by @3')
        self.assertTrue(all(r['status'] == 'ok' for r in checked))
        environment = {'A': self.engine.ada.argument()}
        exec(proof['pythonProof'], environment)
        self.assertEqual(environment['result'], goal)

    def test_open_slots_and_the_identity_on_a_bracket_expression(self):
        slot = run(self.engine, 'Argument', leo('Assume []'), leo('Prove []'), seconds=1)[-1]
        self.assertEqual(slot['status'], 'miss')
        self.assertIn('empty slot', slot['message'])
        request = run(self.engine, 'Argument', leo('Prove [[]:[]]'), seconds=1)[-1]
        self.assertEqual(request['status'], 'miss')
        self.assertIn('separate open slots', request['message'])
        closed = run(self.engine, 'Argument', leo('Assume [[]]'), leo('Prove [[]]'), 'QED', seconds=1)
        self.assertEqual(closed[-1]['value'], '[[[]]:[[]]]')

    def test_given_conclusion_binds_only_unfixed_inputs(self):
        for names, expected in [
            ([], '[[P[]][x][P[x]]:[P[x]]]'),
            (['Formulators P()'], '[[x][P[x]]:[P[x]]]'),
            (['Formulators P(), x'], '[[P[x]]:[P[x]]]'),
        ]:
            with self.subTest(names=names):
                rows = run(self.engine, 'Theory Test', *names, 'Axiom Given P(x), we can conclude P(x)')
                self.assertEqual(rows[-1]['value'], expected)
        phrase = 'Given F(p,q), P(p), we can conclude that F(p,q)'
        self.assertEqual(self.assume(phrase)['value'], '[[F[p][q]][P[p]]:[F[p][q]]]')
        for literal in ['[Given P(x), we can conclude P(x)]', 'F(p, we can conclude q)',
                        'Given F(p, we can conclude q)', 'Given P(x), we cannot conclude P(x)']:
            self.assertEqual(self.engine._given_conditional(literal), literal)
        with self.assertRaises(ValueError):
            self.engine._given_conditional('Given P(x), we can conclude')

    def test_is_true_affirms_each_operand_without_creating_a_formulator(self):
        rows = run(self.engine, 'Theory Test', 'Proof', leo('Assume F(x) is true'),
                   leo('Conclude F(x)'), 'QED')
        self.assertEqual(rows[2]['value'], '[F[]][x][F[x]]')
        self.assertEqual(rows[-1]['status'], 'ok')
        for phrase in ['P(p) is true and Q(q) is false', 'if P(p) is true then Q(q) is true',
                       '(P(p) is true) is false', 'P(p) is true iff Q(q) is true', 'true is true']:
            with self.subTest(phrase=phrase):
                self.assertEqual(self.assume(phrase)['value'],
                                 self.assume(phrase.replace(' is true', ''))['value'])

    def test_is_true_respects_literals_and_declared_patterns(self):
        self.assertEqual(self.assume('P(p) is true', NAMES + ', P() is true')['value'], '[P[p] is true]')
        self.assertEqual(self.assume('p is true', NAMES + ', () is true')['value'], '[[p] is true]')
        literal = self.assume('[P[p] is true]')['value']
        self.assertEqual(literal, '[P[p] is true]')
        self.assertEqual(run(self.engine, *START, 'Assume P(p) is true')[-1]['value'],
                         '[P[] is true][P[p] is true]')

    def test_only_the_matching_occurrence_is_pinned(self):
        plain = self.assume('x is red')
        self.assertEqual(plain['value'], '[x]')
        self.assertEqual(plain['ignoredProse'], [('x is red', 'x')])
        names = NAMES + ', () is red, () is group'
        for phrase, expected in [('x is red', '[x][[x] is red]'),
                                 ('x is a group', '[x][[x] is group]'),
                                 ('[x is red]', '[x is red]')]:
            row = self.assume(phrase, names)
            self.assertEqual(row['value'], expected)
            self.assertNotIn('ignoredProse', row)
        mixed = 'x is blue and y is red'
        row = self.assume(mixed, names)
        self.assertEqual(row['value'], '[x][y][[y] is red]')
        self.assertEqual(row['ignoredProse'], [(mixed, 'x and y is red', [(0, 1), (10, 22)])])
        self.assertEqual(self.assume('x is redder', names)['value'], '[x]')

    def test_internal_prose_is_a_boundary_with_utf16_source_offsets(self):
        for phrase, value, kept, spans in [
            ('𝑥 besides 𝑦', '[𝑥][𝑦]', '𝑥, 𝑦', [(0, 2), (11, 13)]),
            ('F(p, q) alongside Q(q)', '[F[p][q]][Q[q]]', 'F(p, q), Q(q)', [(0, 7), (18, 22)]),
            ('initially i is red', '[i]', 'i', [(10, 11)]),
            ('x is red and y is blue', '[x][y]', 'x and y', [(0, 1), (9, 14)]),
        ]:
            with self.subTest(phrase=phrase):
                row = self.assume(phrase)
                self.assertEqual(row['value'], value)
                self.assertEqual(row['ignoredProse'], [(phrase, kept, spans)])
        repeated = self.assume('x is red, x is red')
        self.assertEqual(repeated['ignoredProse'], [('x is red', 'x')] * 2)

    def test_keep_logic_and_reject_ambiguous_prose(self):
        for phrase in ['P(p) is false', 'P(p) or Q(q)', 'if P(p) then Q(q)']:
            with self.subTest(phrase=phrase):
                direct = run(self.engine, *START, 'Assume ' + phrase)[-1]
                read = self.assume(phrase)
                self.assertEqual(read['status'], 'ok')
                self.assertEqual(read['value'], direct['value'])
                self.assertNotIn('ignoredProse', read)
        for phrase, kept in [('if P(p) then Q(q) clearly', 'if P(p) then Q(q)'),
                             ('p clearly = q', 'p = q')]:
            row = self.assume(phrase)
            self.assertEqual(row['status'], 'ok')
            self.assertEqual(row['value'], self.assume(kept)['value'])
            self.assertEqual(row['ignoredProse'][0][:2], (phrase, kept))
        for phrase in ['x is not red', 'P(p) because Q(q)', 'P(p) cannot hold']:
            self.assertEqual(self.assume(phrase)['status'], 'error')


if __name__ == '__main__':
    main()
