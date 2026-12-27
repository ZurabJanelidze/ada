"""Scope-sensitive saturation and uniformity in the actual bundled editor."""
from contextlib import ExitStack
import importlib
from unittest import TestCase, main

from search_separation import ROOT, runtime, source


class ExpressionStructure(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime((ROOT / 'public/editor/index.html').read_text()))
        cls.ada = cls.editor.ada
        cls.jake = importlib.import_module('ada_saturation')

    def rows(self, lines):
        self.ada.notebook(printing=False, mode='console')
        cache = self.editor.DocumentCache()
        cache.uniform_search = False
        return self.editor.run_document(lines, list(map(str,range(1,len(lines)+1))),
                                        cache=cache, seconds=0)['rows']

    def test_v57_scan_rechecks_recorded_deductions_when_only_the_record_changes(self):
        html = (ROOT / 'public/editor/index.html').read_text()
        with runtime(html.replace(source(html, 'ada-source'), source(html, 'ada-source-v57'), 1)) as editor:
            editor.ada.notebook(printing=False, mode='console')
            cache = editor.DocumentCache()
            cache.strict_insertion = True
            cache.search_lines = set()
            cache.uniform_search = True
            lines = ['Argument Sample', 'Formulators F(), x, M(,)', 'Assume M(F(),F(x))',
                     'Prove M(F(),F(x)) by using citation', 'QED']

            def inspect(actions):
                cache.structure_replay = {'4': actions} if actions else {}
                return editor.run_document(lines, list('12345'), seconds=0, cache=cache)['rows'][3]

            # A checked citation can still be non-uniform. Inspect the actual
            # deduction even when the preference for NEW proofs is uniform.
            statement = '[M[F[]][F[x]]]'
            result = inspect([['restate', statement]])
            self.assertEqual(result['status'], 'ok')
            self.assertTrue(result['uniformity'] and result['saturation'])
            self.assertEqual(inspect([['assume', statement]])['status'], 'error')
            self.assertEqual(inspect(None)['status'], 'miss')
            self.assertEqual(inspect([['restate', statement]])['status'], 'ok')

    def test_relative_to_bindings_and_positions(self):
        for text, fixed, saturated, uniform in (
            ('[P[]]', (), True, True),
            ('[P[]]', ('P[]',), False, True),
            ('[P[]][P[x]]:[P[y]]', (), True, True),
            ('[P[]][P[x]]:[P[y]]', ('P[]',), False, False),
            ('[P[][]][P[][x]]:[P[][y]]', (), False, True),
            ('[P[][]][P[][x]]:[P[y][]]', (), False, False),
            ('[P[][]][P[x][x]]:[P[y][z]]', (), True, True),
            ('[[P[]]:[P[a]]][[P[]]:[Q[P[]]]]', (), False, True),
            ('[P[]][[P[]]:[Q]]:[P[x]]', (), False, False),
            ('[a]:[P[]][P[a]]', (), True, True),
            ('T[P[]]', (), False, True),
            ('[]:[P[a]]', (), False, True),
            ('[P[a]]:[]', (), False, True),
            (':[P[a]]', (), True, True),
        ):
            with self.subTest(text=text,fixed=fixed):
                result = self.ada.expression_structure(text, fixed)
                self.assertEqual(result, dict(saturated=saturated, uniform=uniform))
                self.assertEqual(self.jake.saturated(text, fixed), saturated)
                self.assertFalse(result['saturated'] and not result['uniform'])
        with self.assertRaises(ValueError):
            self.ada.expression_structure('P[')

    def test_standalone_preview_and_outer_closing(self):
        preview, = self.rows(['For any N(), c, if N(c) then T(N())'])
        self.assertEqual(preview['expressionStructure'], dict(saturated=False, uniform=False))
        rows = self.rows(['Argument R','Formulators T(), N(), c','Assume N(c)',
                          'Assume T(N())','Conclude T(N())','QED'])
        self.assertTrue(all(r['status']=='ok' for r in rows))
        self.assertEqual([i for i,r in enumerate(rows) if r.get('uniformity')], [5])
        self.assertEqual([i for i,r in enumerate(rows) if r.get('saturation')], [3,4,5])
        self.assertIn('N()', rows[5]['uniformity'][0])

    def test_ordinary_axiom_and_two_kinds_of_definitions(self):
        rows = self.rows(['Theory R','Formulators T(), N(), c','Axiom T(N())',
                          'Definition D(x) = T(N())','Theorem-Definition E(x) = T(N())'])
        self.assertTrue(all(r['status']=='ok' for r in rows))
        self.assertEqual(rows[1]['expressionStructure'],dict(saturated=True, uniform=True))
        for row in rows[2:]:
            self.assertEqual(row['expressionStructure'],dict(saturated=False, uniform=True))
            self.assertIn('Place 1 of N()', row['saturation'][0])
            self.assertNotIn('uniformity', row)

    def test_saturated_claim_and_result_do_not_certify_a_deduction(self):
        lines = ['Theory R','Formulators a, V(), d',
                 'Axiom For any F(), if F(d) then F(a)','Axiom V(d) implies V(d)',
                 'Theorem V(a) implies V(d)','Proof']
        for template, mixed in [('(V() implies V(d))', True), ('(u) ↦ (V(u) implies V(d))', False)]:
            rows = self.rows(lines + [f'Conclude by @3 with {template}: V(a) implies V(d)', 'QED'])
            self.assertTrue(all(r['status']=='ok' and not r.get('structureIncomplete') for r in rows))
            for row in rows[4:]:
                self.assertEqual(row['expressionStructure'], dict(saturated=True,uniform=True))
            for key in ('uniformity','saturation'):
                self.assertEqual([i for i,r in enumerate(rows) if r.get(key)], [6] if mixed else [])

    def test_nested_steps_and_incomplete_inspection(self):
        a = self.ada
        from types import SimpleNamespace
        child = ({}, [('assumption',a.exp('[P[]]')), ('conclusion',a.exp('[T[P[]]]'))])
        arg = SimpleNamespace(_steps=[('conclusion',a.exp('[Q[a]]'))],_display_notes={0:(None,child)})
        for broken in (False, True):
            row = dict(status='ok',kind='prove',value='[Q[a]]')
            if broken:
                arg._display_notes[0] = (None, ({}, [(None,)]))
            self.editor._uniform_diagnostics(row, arg, 0, ('T[]','Q[]','a'), '', None, [])
            self.assertEqual(row['status'], 'ok')
            self.assertEqual(bool(row.get('structureIncomplete')), broken)
            if not broken:
                self.assertTrue(row['expressionStructure']['saturated'])
                self.assertIn('P()',row['saturation'][0])

    def test_no_false_warning_for_valid_positional_and_structural_inputs(self):
        rows = self.rows(['Theory R','Formulators P(), Q(), a','Axiom P(a)',
                          'Axiom For any F(), if F(a) then Q(a)',
                          'Theorem Q(a)','Proof','Conclude by @4 with P(): Q(a)','QED'])
        self.assertTrue(all(r['status']=='ok' for r in rows))
        self.assertFalse(any(r.get(k) for r in rows for k in ('uniformity','saturation','structureIncomplete')))
        self.assertFalse(any('standard' in r for r in rows))  # Legacy kernel.


class StandardSpecialisation(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / 'public/editor/index.html').read_text()
        cls.editor = stack.enter_context(runtime(html.replace(
            source(html, 'ada-source'), source(html, 'ada-source-v57'), 1)))

    def setUp(self):
        self.editor.ada.notebook(printing=False, mode='console')
        self.cache = self.editor.DocumentCache()
        self.cache.search_lines = set()
        self.cache.strict_insertion = True

    def inspect(self, lines):
        return self.editor.run_document(lines, [str(i+1) for i in range(len(lines))],
                                        seconds=0, cache=self.cache)['rows']

    def test_named_maps_are_independent_of_saturation(self):
        for template, goal, standard in (
            ('T(u,v,w)', 'T(a,b,d)', True),
            ('V(a,b)', 'V(a,b)', True),       # Constant.
            ('V(u,w)', 'V(a,d)', True),       # Omit the middle position.
            ('V(u,u)', 'V(a,a)', False),      # Diagonal.
            ('V(v,u)', 'V(b,a)', False),      # Permuting.
            ('T(v,u,u)', 'T(b,a,a)', False),  # Abstract.
        ):
            with self.subTest(template=template):
                rows = self.inspect(['Theory R', 'Formulators a, b, V(,), d, T(,,)',
                                     'Axiom For any F(,,), F(a,b,d)', 'Theorem '+goal, 'Proof',
                                     f'Conclude by @3 with (u,v,w) ↦ ({template}): {goal}', 'QED'])
                self.assertTrue(all(r['status'] == 'ok' for r in rows))
                self.assertFalse(any(r.get(k) for r in rows for k in
                                     ('uniformity', 'saturation', 'structureIncomplete')))
                self.assertIs(rows[5]['standard'], standard)

    def test_positional_maps_keep_their_source_positions(self):
        ada = self.editor.ada
        arg = ada.argument(name='Example', theme='theory', dialect='original')
        rule = ada.exp('[F[][][]]:[F[a][b][d]]')
        fixed = ('a', 'b', 'd', 'V[][]')
        for item in (*fixed, rule):
            arg.assume(item)
        for positions, standard in (((1, 3), True), ((1, 1), False), ((2, 1), False)):
            start = len(arg._steps)
            statement = arg._apply(rule, ('V[][]', positions))
            row = dict(kind='conclude', status='ok', value=str(statement))
            self.editor._uniform_diagnostics(row, arg, start, fixed, '', None, [])
            self.assertNotIn('structureIncomplete', row)
            self.assertIs(row['standard'], standard)

    def test_nested_record_changes_verdict_without_changing_the_goal(self):
        lines = ['Argument R', 'Formulators a, V(,), d', 'Assume For any F(,,), F(a,a,d)',
                 'Prove V(a,a) by using citation', 'QED']
        for body, expected in [('V[u][v]', True), ('V[u][u]', False),
                               ('V[u][w]', None), ('V[u][v]', True)]:
            value = dict(parameters=['u', 'v', 'w'], body=body)
            operation = ['apply', '[F[][][]]:[F[a][a][d]]', [value], []]
            self.cache.structure_replay = {'4': [['argument', [operation], None]]}
            result = self.inspect(lines)[3]
            if expected is None:
                self.assertEqual(result['status'], 'error')
                self.assertNotIn('standard', result)
            else:
                self.assertEqual(result['status'], 'ok')
                self.assertIs(result['standard'], expected)


if __name__ == '__main__':
    main()
