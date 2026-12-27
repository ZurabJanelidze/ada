"""Regression checks for the editor's proof printer, independent of tactic choice."""
from contextlib import ExitStack
from copy import deepcopy
import unittest

from benchmark_uniform_search import numbers
from editor_term_binders import INTRO
from search_separation import ROOT, run, runtime, source


class ProofNames(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime((ROOT / 'public/editor/index.html').read_text()))
        cls.ada = cls.editor.ada

    def test_local_groups_and_arity(self):
        # q and v carry both a depth and an index. A kernel freshening
        # suffix can follow the tactic's original spelling.
        for name in ("xᵐ13", "b2v1", "b2v01'", "vᵇ0ᵢ0", "pᵢ2", "qᵐ4ᵛ1", "j9", "tᵐ14"):
            for slots in ("", "[]", "[][]"):
                with self.subTest(name=name, slots=slots):
                    self.assertEqual(self.editor._short_stem(name + slots), name[0] + slots)
        for notation in ("Big[]", "Pair[][]", "[] is a set", "[]b2v1[]", "b2v1name", "axisᵐ13"):
            self.assertEqual(self.editor._short_stem(notation), notation)

    def test_simultaneous_assumptions_and_pinned_tokens(self):
        names = {'x': 'x', 'xᵐ13': 'xᵐ13', 'b2v1[]': 'b2v1[]'}
        self.editor._extend_names(names, ['xᵐ11', 'xᵐ12', 'xᵐ13', 'b2v1[]'])
        self.assertEqual(list(names.values()), ['x', 'xᵐ13', 'b2v1[]', 'y', 'z'])
        statement = self.ada.exp('[b2v1[xᵐ11]][b2v1[xᵐ12]][b2v1[xᵐ13]]')
        self.assertEqual(self.editor._display_form(statement, names), '[b2v1[y]][b2v1[z]][b2v1[xᵐ13]]')

    def test_nested_binders_keep_their_pins(self):
        original = self.ada.exp('[b2v1][[b1v0][M[b2v1][b1v0]]:[P[b1v0]]]:[P[b2v1]]')
        names = {'b':'b', 'M[][]':'M[][]', 'P[]':'P[]'}
        shown = self.editor._display_form(original, names)
        self.assertEqual(shown, '[c][[d][M[c][d]]:[P[d]]]:[P[c]]')
        self.assertEqual(self.ada._pinBindings(shown), self.ada._pinBindings(original))
        self.assertEqual(self.editor._display_form(original, names, simplify=False), original)
        predicate = self.ada.exp('[tᵐ14[]][tᵐ14[x]]:[M[x][x]]')
        self.assertEqual(self.editor._display_form(predicate, names), '[t[]][t[x]]:[M[x][x]]')

    def test_sibling_term_binders_reuse_a_letter(self):
        names = {t: t for t in ('{[]∈[]|[]}', 'A', 'F[]', 'M[][]')}

        def term(x):
            return f'{{[{x}]∈[A]|[F[{x}]]}}'

        for left, right in (("x'0''", "x'''''"), ("x'02", "x28"), ("x₈", "x₇''")):
            with self.subTest(left=left, right=right):
                original = self.ada.exp(f'M[{term(left)}][{term(right)}]')
                shown = self.editor._display_form(original, names)
                self.assertEqual(shown, f'M[{term("x")}][{term("x")}]')
                self.assertTrue(self.ada.semanticEquivalence(original, shown, set(names)))
                self.assertEqual(self.editor._display_form(original, names, simplify=False), original)

    def test_local_term_binders_avoid_capture(self):
        # The last argument binds a name in the first. The outer x and
        # the two local names occur together in the innermost expression.
        names = {t: t for t in ('B[][]', 'R[][][]')}
        original = self.ada.exp("[x]:[B[B[R[x][x'0][x'02]][x'02]][x'0]]")
        shown = self.editor._display_form(original, names)
        self.assertEqual(shown, '[x]:[B[B[R[x][y][z]][z]][y]]')
        self.assertTrue(self.ada.semanticEquivalence(original, shown, set(names)))
        body = self.ada.exp("B[R[x][x'02][x'02]][x'02]")
        mapped = self.editor._display_form(self.ada.abstract(('x',), body), names)
        self.assertEqual(mapped.body, 'B[R[x][y][y]][y]')

    def test_term_arguments_are_not_automatically_binders(self):
        names = {"x'02": "x'02", 'B[][]': 'B[][]', 'P[]': 'P[]'}
        for text in ("B[x'02][P[x'02]]", "P[x'0]", "B[x'0][x'0]",
                     "B[x'0][x'0][P[x'0]]", "B[x'0][P[x'01]]"):
            with self.subTest(text=text):
                self.assertEqual(self.editor._display_form(self.ada.exp(text), names), text)

    def generated(self, editor, claim, *prior, engine='leo'):
        prefix = ['Theory Example', *prior, 'Theorem ' + claim]
        def check(lines, seconds):
            editor.ada.notebook(printing=False, mode='console')
            cache = editor.DocumentCache()
            cache.search_engine = engine
            cache.strict_insertion = True
            labels = list(numbers('QED' if s.startswith('QED ') else s for s in lines))
            rows = editor.run_document(lines, labels, seconds=seconds, cache=cache)['rows']
            for line, row in zip(lines, rows):
                self.assertEqual(row['status'], 'ok', (line, row.get('message')))
                self.assertFalse(row.get('pending') or row.get('provisional'), line)
            return rows[-1]
        proof = check([*prefix, f'Prove @{len(prefix)}'], 3)
        self.assertEqual(proof['economy']['engine'], engine)
        check([*prefix, *proof['sourceSteps']], 0)
        return proof

    def test_inference_names_in_both_declaration_orders(self):
        premise = '(X(x) or Y(y)) is false'
        result = 'X(x) is false and Y(y) is false'
        for engine in ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris'):
            for opening, inputs in (('If we are given', 'X(), x, Y(), y'),
                                    ('For any x, y, X(), Y(), if', 'x, y, X(), Y()')):
                with self.subTest(engine=engine, inputs=inputs):
                    proof = self.generated(self.editor, f'{opening} {premise} then {result}', engine=engine)
                    for key in ('sourceSteps', 'proofLines'):
                        steps = proof[key]
                        self.assertEqual(next(s for s in steps if s.startswith('Let ')),
                                         f'Let {inputs} be such that {premise}')
                        self.assertIn('Assume X(x)', steps)
                        self.assertIn('Assume Y(y)', steps)
                        self.assertIn('Conclude ' + result, steps)
                    self.assertIn('X(x) or Y(y)', proof['proofReadings'].values())
                    self.assertIn('[X[x]]', next(line for line in proof['trace'].splitlines() if '╠' in line))

    def test_nested_and_sibling_inputs(self):
        # An inner tactic can independently choose u₆ as its private name.
        proof = self.generated(self.editor, 'For any Left(), u₆, if Left(u₆) then '
                               '(for any Right(), second, if Right(second) then Left(u₆))')
        self.assertIn('Let Right(), second be such that Right(second)', proof['sourceSteps'])
        self.assertIn('Conclude Left(u₆)', proof['sourceSteps'])
        steps = self.generated(self.editor, 'For any m, n, m = n iff n = m')['sourceSteps']
        self.assertIn('Let m, n be such that m = n', steps)
        self.assertIn('Let m, n be such that n = m', steps)

    def test_notation_subscripts_and_application_inputs(self):
        for claim, expected in (
            ('For any p₁, p₂, R(,), if R(p₁,p₂) then R(p₁,p₂)', 'Let p₁, p₂, R(,) be such that R(p₁, p₂)'),
            ('For any P(,), P(), q, if P(P(q),q) then P(P(q),q)', 'Let P(,), P(), q be such that P(P(q), q)'),
            ('For any x, y, () is in (), if x is in y then x is in y', 'Conclude x is in y'),
            ('For any x, y, P(), if x = y and P(x) then P(y)', 'Conclude @3.1.1#4(P())'),
        ):
            with self.subTest(claim=claim):
                self.assertIn(expected, self.generated(self.editor, claim)['sourceSteps'])

    def test_v57_polish_uses_the_names_in_each_written_argument(self):
        html = (ROOT / 'public/editor/index.html').read_text()
        with runtime(html.replace(source(html, 'ada-source'), source(html, 'ada-source-v57'), 1)) as editor:
            editor.ada.notebook(printing=False, mode='console')
            cache = editor.DocumentCache()
            cache.strict_insertion = True
            lines = ['Theory Example']
            # The editor wraps each handwritten argument in a checking block.
            # Its variables need not use the same spelling as the theorem.
            for x, y, f in [('x', 'y', 'F'), ('x', 'y', 'F'), ('p₁', 'p₂', 'Q₄')]:
                claim = len(lines) + 1
                given = f'Let {x}, {y}, {f}() be such that {x} = {y}, {f}({x})'
                lines.extend(['Theorem For any x, y, F() if x = y, F(x) then F(y)',
                              f'Proof !checking @{claim}', 'Proof', given,
                              f'Conclude @{claim+3}#5', f'Conclude @{claim+3}#4({f}())',
                              'QED', 'QED', f'Proof of @{claim} by @{claim+1}'])
                def check(commands):
                    labels = [str(i + 1) for i in range(len(commands))]
                    return editor.run_document(commands, labels, seconds=0, cache=cache)['rows']
                rows = check(lines.copy())
                self.assertTrue(all(r['status'] == 'ok' for r in rows))
                polished = rows[claim]['polished']
                self.assertEqual(polished['sourceSteps'][2:5], [
                    given, f'Conclude {f}({x})', f'Conclude @{claim+1}.1.1#4({f}())'])
                self.assertEqual(polished['proofReadings'][4], f'{f}({y})')
                self.assertIn(f'{x} = {y}', polished['proofReadings'][5])
            # Editing the deduction must still invalidate the result. Restoring
            # it through the incremental checker must restore the same names.
            invalid = lines.copy()
            invalid[-4] = 'Conclude missing'
            self.assertNotEqual(check(invalid)[-4]['status'], 'ok')
            self.assertEqual(check(lines)[claim]['polished'], polished)

    def test_v55_previous_declarations_and_witness(self):
        html = (ROOT / 'public/editor/index.html').read_text()
        with runtime(html.replace(source(html, 'ada-source'), source(html, 'ada-source-v55'), 1)) as editor:
            proof = self.generated(editor, 'For any w₁, P(), if P(w₁) then (there is some y such that P(y))',
                                   'Axiom For any w₁, P(), if P(w₁) then P(w₁)')
            self.assertIn('Let w₁, P() be such that P(w₁)', proof['sourceSteps'])

    def polished_search(self, editor, lines, header, command):
        """Check fresh output, both zero-search replays and the printed proof itself."""
        def check(commands, labels, seconds=0, cache=None):
            editor.ada.notebook(printing=False, mode='console')
            rows = editor.run_document(commands, labels, seconds=seconds, cache=cache)['rows']
            for line, row in zip(commands, rows):
                self.assertEqual(row['status'], 'ok', (line, row.get('message')))
                self.assertFalse(row.get('pending') or row.get('provisional'), line)
            return rows

        labels = [str(i + 1) for i in range(len(lines))]
        for mode in (None, 'replay_lines', 'structure_replay'):
            cache = editor.DocumentCache()
            cache.search_engine = 'leo'
            cache.strict_insertion = True
            if mode:
                setattr(cache, mode, {labels[command]: recipe})
            rows = check(lines, labels, 0 if mode else 2, cache)
            if not mode:
                recipe = rows[command]['checkedSteps']
                original = deepcopy(recipe)
            self.assertEqual(recipe, original)
            polished = rows[header]['polished']
            steps = lines[:header] + polished['sourceSteps']
            check(steps, list(numbers('QED' if s.startswith('QED ') else s for s in steps)))
            yield rows[command]['sourceSteps'], polished

    def test_v60_polish_recovers_names_inside_automatic_proofs(self):
        # The same shape as the Sets result that a difference is a subset.
        lines = ['Theory Example', 'Formulators () is a set, M(,), Diff(,), Sub(,)',
                 'Axiom For any x, y, if x is a set then (Diff(x,y)) is a set',
                 'Axiom For any x, y, z, if M(z,Diff(x,y)) then M(z,x)',
                 'Axiom For any u, v, if u is a set, v is a set, '
                 '(for any w, M(w,u) implies M(w,v)) then Sub(u,v)',
                 'Theorem For any A, B, if A is a set then Sub(Diff(A,B),A)',
                 'Proof !checking @6', 'Prove @6', 'QED', 'Proof of @6 by @7']
        with runtime((ROOT / 'public/editor/index.html').read_text(), kernel='60') as editor:
            for source, polished in self.polished_search(editor, lines, 6, 7):
                opening = 'Let A, B be such that A is a set'
                self.assertIn(opening, source)
                self.assertIn(opening, polished['sourceSteps'])
                self.assertIn('Conclude @3(A, B)', polished['sourceSteps'])
                self.assertIn('Sub(Diff(A, B), A)', polished['proofReadings'].values())

    def test_v60_polish_respects_handwritten_aliases_and_the_inner_goal(self):
        # The outer theorem, handwritten argument and computed subgoal all
        # use different spellings. Each block should keep its own inputs.
        given = 'Let x₁, Q₇() be such that Q₇(x₁)'
        lines = ['Theory Example',
                 'Theorem For any A, R(), if R(A) then (for any Z, S(), if S(Z) then R(A))',
                 'Proof !checking @2', 'Proof', given,
                 'Compute for any Item₃, Test₈(), if Test₈(Item₃) then Q₇(x₁)',
                 'QED', 'QED', 'Proof of @2 by @3']
        with runtime((ROOT / 'public/editor/index.html').read_text(), kernel='60') as editor:
            for source, polished in self.polished_search(editor, lines, 2, 5):
                opening = 'Let Item₃, Test₈() be such that Test₈(Item₃)'
                self.assertIn(opening, source)
                self.assertEqual(polished['sourceSteps'][2:6],
                                 [given, 'Proof', opening, 'Conclude Q₇(x₁)'])
                self.assertIn('Test₈(Item₃)', polished['proofReadings'][6])

    def test_written_comprehensions_replay_without_search(self):
        claim = 'Theorem For any a, P(), we have ({x∈a|P(x)}) is a set'
        for engine in ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris'):
            with self.subTest(engine=engine):
                self.ada.notebook(printing=False, mode='console')
                cache = self.editor.DocumentCache()
                cache.search_engine = engine
                lines = [*INTRO, claim, 'Prove @4']
                result = self.editor.run_document(lines, list('12345'), seconds=2, cache=cache)
                proof = result['rows'][-1]
                self.assertEqual(proof['status'], 'ok', proof.get('message'))
                self.assertEqual(proof['economy']['engine'], engine)
                steps = proof['sourceSteps']
                for text in (' '.join(steps), ' '.join(proof['proofReadings'].values())):
                    self.assertIn('∈', text)
                    self.assertNotRegex(text, r"\{[^∈]*['′’0-9₀-₉]")
                for row in run(self.editor, *lines[:-1], *steps, seconds=0):
                    self.assertEqual(row['status'], 'ok', row.get('message'))

    def test_map_avoids_free_and_already_printed_names(self):
        # The body needs its free j, and another visible token already prints as k.
        original = self.ada.abstract(('j9','j10'), self.ada.exp('M[j9][M[j][j10]]'))
        names = {'M[][]':'M[][]', 'kᵐ3':'k'}
        shown = self.editor._display_form(original, names)
        self.assertEqual(shown.parameters, ('l','m'))
        self.assertEqual(shown.body, 'M[l][M[j][m]]')
        self.assertEqual(self.editor._display_form(original, names, simplify=False), original)


if __name__ == '__main__':
    unittest.main()
