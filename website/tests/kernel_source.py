"""Run with python3 -B tests/kernel_source.py after rebuilding the editor."""
from contextlib import ExitStack
from hashlib import sha256
import json
from unittest import TestCase, main
from unittest.mock import patch

from editor_term_binders import INTRO
from search_separation import ROOT, runtime, source


class KernelSources(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / 'public/editor/index.html').read_text()
        cls.old = source(cls.html, 'ada-source')
        cls.new = source(cls.html, 'ada-source-v54')
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.engine = stack.enter_context(runtime(cls.html.replace(cls.old, cls.new, 1)))
        cls.ada = cls.engine.ada

    def setUp(self):
        self.ada.notebook(printing=False, mode='console')

    def test_versions_and_old_checker(self):
        self.assertEqual(self.ada.__version__, '54')
        self.assertEqual(self.new, (ROOT / 'src/editor/ada_v54.py').read_text())
        self.assertEqual(sha256(self.old.encode()).hexdigest(),
                         'a6047673c35d48272bdaad071bcf0a042e7d3e2c98ab90e1d248f72a41725b19')
        self.assertEqual(self.old, json.loads((ROOT / 'worker/runtime.json').read_text())['ada.py'])

    def test_real_compute_only_changes_the_copy(self):
        a = self.ada.argument(auto_declare=True)
        goal = '[[x]:[[F[]][F[x]]:[F[x]]]]'
        self.assertEqual(a.compute(goal), goal)
        raw = a()
        self.assertIn("''", raw)
        before = list(a._steps), list(a._transcript_parts), a._display_notes.copy()
        compact = a.proof_source()
        self.assertNotIn("'", compact)
        self.assertTrue(self.ada.semanticEquivalence(raw, compact))
        self.assertEqual(self.ada._pinBindings(raw), self.ada._pinBindings(compact))
        self.assertEqual(compact, a.proof_source())
        self.assertEqual((a._steps, a._transcript_parts, a._display_notes), before)
        self.assertEqual(raw, a())
        self.assertEqual(a.restate(goal), goal)

    def test_shortening_does_not_reserve_a_later_output(self):
        ada = self.ada
        a = ada.argument()
        a.assume('P[]', 'R[]', 'a')
        rule, = ada.components(a.assume(':[w][P[w]]'))
        child = ada.argument(a)
        child.assume('x')
        child.assume('R[x]')
        child.restate('R[x]')
        child.end()
        a.conclude(child)
        self.assertIn('[x][R[x]]', a.proof_source())
        with self.assertRaises(ValueError):
            a._apply(rule, full_only=True, outputs=("x'",))
        self.assertEqual(a._apply(rule, full_only=True, outputs=('x',)), '[x][P[x]]')
        self.assertIn('[y][R[y]]', a.proof_source())
        self.assertIn('[x][P[x]]', a.proof_source())
        with self.assertRaises(ValueError):
            a.restate('R[x]')

    def test_one_pin_can_bind_several_names(self):
        ada = self.ada
        scope = ada.ProofSource({'R[][]'})
        original = "[x][x'']:[R[x][x'']]"
        bad = '[x][x]:[R[x][x]]'
        self.assertEqual(ada._pinBindings(original), ada._pinBindings(bad))
        self.assertEqual(scope.expression(original, hint=bad), '[x][y]:[R[x][y]]')
        # Omitting an unused input can be evidence equivalent but changes a call.
        self.assertEqual(scope.expression("[u''][x]:[R[x][x]]", hint='[x]:[R[x][x]]'),
                         '[u][x]:[R[x][x]]')
        self.assertEqual(scope.expression(":[x''][R[x''][x'']]", hint=':[R][R[R][R]]'),
                         ':[x][R[x][x]]')
        self.assertEqual(scope.expression("[F''[]]:[F''[x]]", hint='[z]:[z]'),
                         '[F[]]:[F[x]]')

    def test_scope_order_sibling_reuse_and_literal_notation(self):
        ada = self.ada
        fixed = {'R[][][]','B[][]',"N'[]",'x[]'}
        scope = ada.ProofSource(fixed)
        nested = "[x']:[B[B[R[x'][x'0][x'02]][x'02]][x'0]]"
        self.assertEqual(scope.expression(nested), '[y]:[B[B[R[y][z][u]][u]][z]]')
        siblings = "R[B[x'][N'[x']]][B[x'0][N'[x'0]]][B[x''][N'[x'']]]"
        self.assertEqual(scope.expression(siblings), "R" + "[B[y][N'[y]]]" * 3)
        for value in ("B[x''][x'']", "N'[x'']", "B[x''][N'[b]]", "[N'[]][N'[a]]"):
            self.assertEqual(scope.expression(value), value)
        unpinned = "A''[z'']"
        self.assertEqual(scope.expression(unpinned, hint='K[t]'), unpinned)
        with self.assertRaises(ValueError):
            ada.ProofSource({'x': 'X', 'y': 'X'})
        with self.assertRaises(ValueError):
            ada.ProofSource({'x[]': 'x'})

    def test_abstraction_shadows_an_ambient_name(self):
        ada = self.ada
        scope = ada.ProofSource({"x'": 'x', 'R[][]': 'R[][]'})
        local = ada.abstract(('x',), "R[x][x']")
        self.assertEqual(scope.input(local), ada.abstract(('y',), 'R[y][x]'))
        shadow = ada.abstract(("x'",), "R[x'][x']")
        self.assertEqual(scope.input(shadow), ada.abstract(('x',), 'R[x][x]'))
        self.assertEqual(scope.input("x'"), 'x')

    def test_wide_and_deep_structures_are_iterative(self):
        ada = self.ada
        scope = ada.ProofSource({'P[]'})
        expr = ('P[' * 3000) + "[x'']:[P[x'']]" + (']' * 3000)
        self.assertEqual(scope.expression(expr), expr.replace("''", ''))
        siblings = "[[x'']:[P[x'']]]" * 500
        self.assertEqual(scope.expression(siblings), "[[x]:[P[x]]]" * 500)
        group = ''.join("[F'" + str(n) + "[]]" for n in range(500)) + ':[P[a]]'
        compact = scope.expression(group)
        self.assertNotIn("'", compact)
        self.assertTrue(ada.semanticEquivalence(group, compact, {'P[]'}))
        self.assertEqual(len(ada._input_positions(str(compact), {'P[]'})), 500)

    @staticmethod
    def view(engine, lines, imports=()):
        cache = engine.DocumentCache()
        cache.language_imports = []
        with patch.object(engine, '_guided_compute', side_effect=AssertionError('Search during replay')):
            data = engine.run_document(lines, list(map(str, range(1,len(lines)+1))),
                                       imports=list(imports), cache=cache, seconds=0)
        return data

    def test_generated_proofs_replay_identically_on_both_kernels(self):
        engine = self.engine
        for name in ('leo', 'anna', 'cole', 'lisa', 'jake'):
            with self.subTest(engine=name):
                cache = engine.DocumentCache()
                cache.search_engine = name
                claim = 'Theorem For any a, P(), we have ({x∈a|P(x)}) is a set'
                prefix = [*INTRO, claim]
                row = engine.run_document(prefix+['Prove @4'], list('12345'), seconds=3, cache=cache)['rows'][-1]
                self.assertEqual(row['status'], 'ok', row.get('message'))
                self.assertEqual(row['economy']['engine'], name)
                lines = prefix + row['sourceSteps']
                current = self.view(engine, lines)
                with runtime(self.html) as original:
                    prior = self.view(original, lines)
                    self.assertEqual(prior['pythonTheory'], current['pythonTheory'])
                    exec(current['pythonTheory'], {'__name__': 'replay'})
                self.assertIn("ξ'", str([r.get('value') for r in prior['rows']]))
                for r in current['rows']:
                    self.assertFalse(r.get('gap'), r)
                    for item in (r['value'], r.get('rule', ''), *r.get('inputs', ())):
                        self.assertNotIn("'", item)
                exec(current['pythonTheory'], {'__name__': 'replay'})

    def test_parent_header_discharge_and_intentional_primes(self):
        lines = ["Theory R", "Formulators P(), N'()", 'Axiom For any x, if P(x) then P(x)',
                 'Proof', 'Assume x, P(x)', "Assume x', P(x')",
                 "Conclude by @3 with x': P(x')", 'QED']
        parent = dict(title='R',alias='R',lines=lines,numbers=list('12345678'))
        for case in (self.view(self.engine,lines),
                     self.view(self.engine,['Theory Child'],[parent])['languageImports'][0]):
            rows = case['rows']
            self.assertEqual(rows[1]['value'], "[P[]][N'[]]")
            self.assertEqual(rows[3]['value'], rows[7]['value'])
            self.assertEqual(rows[4]['value'], '[x][P[x]]')
            self.assertEqual(rows[5]['value'], "[x'][P[x']]")
            self.assertEqual(rows[6]['value'], "[P[x']]")
            self.assertEqual(rows[6]['rule'], '[y][P[y]]:[P[y]]')
            self.assertEqual(rows[6]['inputs'], ["y ← x'"])

    def test_theorem_definition_acquires_its_name_at_discharge(self):
        lines = ['Theory R', 'Formulators a, P()', 'Axiom For any D(), if D(a) then D(a)',
                 'Introduce !claim D(x) = P(x)', 'Proof !checking @4',
                 'Introduce D(x) = P(x)', 'QED']
        output = self.view(self.engine, lines)
        values = [r['value'] for r in output['rows'][3:]]
        self.assertTrue(values[0].startswith('[D[]]'), values)
        self.assertEqual(len(set(values)), 1)
        with runtime(self.html):
            exec(output['pythonTheory'], {'__name__': 'replay'})

    def test_unsafe_scope_rolls_back_all_references(self):
        engine = self.engine
        lines = ['Theory R', 'Formulators P()', 'Axiom For any x, if P(x) then P(x)',
                 'Proof', 'Assume x, P(x)', 'Conclude by @3 with x: P(x)', 'QED']
        with patch.object(self.ada.ProofSource, 'application', side_effect=ValueError('unsafe')):
            rejected = self.view(engine, lines)
        present = engine._present_step
        def incomplete(row, *args):
            present(row, *args)
            if row['kind'] == 'assume':
                raise ValueError('missing map')
        with patch.object(engine, '_present_step', incomplete):
            incomplete_view = self.view(engine, lines)
        with runtime(self.html) as original:
            self.assertEqual(rejected, self.view(original, lines))
        self.assertEqual(incomplete_view, rejected)


if __name__ == '__main__':
    main()
