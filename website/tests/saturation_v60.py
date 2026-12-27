"""Compare v60 order, saturation, proof inspection and search in the bundled editor."""
from contextlib import ExitStack
import importlib
from unittest import TestCase, main

from search_separation import ROOT, runtime


class SaturationV60(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime(cls.html, kernel='60'))
        cls.ada = cls.editor.ada
        cls.policy = importlib.import_module('ada_saturation')

    def setUp(self):
        self.ada.notebook(printing=False, mode='console')

    def test_order_zero_in_each_scope(self):
        for text, fixed, order in (
            ('', (), 0), ('[]', (), 1), ('F[][]', (), 2),
            ('K[F[][]]', (), 0), ('K[F[][]]', ('F[][]',), 2),
            ('K[F[]][F[x]]', (), 0), ('K[F[][x]]', (), 1),
            ('[F[]][F[]]', (), 1), ('[F[]][F[]]:[F[a]]', (), 1),
            ('[K[F[]]][L[F[]]]', (), 0), ('[K[F[]]][L[F[]]]', ('F[]',), 2),
            ('K[G[F[]]][F[]]', (), 1), ('[F[]][[F[]]:[F[a]]]:[F[b]]', (), 1),
            ('[]:[Q[a]]', (), 1), ('[F[]]:[]', (), 1),
            ('@[![F[]]![x]:[F[x]]]', (), 0), ('@[![F[]]![x]:[F[x]]]', ('F[]',), 1),
            ('[[t][F[t]]%[K[P[]]]]', (), 0), ('[[t][F[t]]%[K[P[]]]]', ('P[]',), 1),
            ('[[t][F[t]]%[R[t][]]]', (), 1),
        ):
            with self.subTest(text=text, fixed=fixed):
                self.assertEqual(self.ada.order(text, fixed), order)
                self.assertEqual(self.ada.isSaturated(text, fixed), order == 0)
                self.assertEqual(self.policy.saturated(text, fixed), order == 0)
                self.assertEqual(bool(self.editor._saturation_issues(text, fixed)), order > 0)
                structure = self.ada.expression_structure(text, fixed)
                self.assertEqual(structure['saturated'], order == 0)
                if order == 0:
                    self.assertTrue(structure['uniform'])

    def test_diagnostics_identify_only_the_unfilled_arguments(self):
        issues = self.editor._saturation_issues
        self.assertEqual(dict(issues('K[F[][]][F[x][]]')), {'F[][]': (2,)})
        self.assertEqual(dict(issues('[F[][]][F[][]]:[F[a][b]]')), {'F[][]': (1, 2)})
        self.assertEqual(dict(issues('[F[]]:[]')), {'[]:[]': (2,)})

    def test_earlier_versions_keep_their_classifications(self):
        for version in ('53', '54', '55', '57', '58', '59'):
            with self.subTest(version=version), runtime(self.html, kernel=version) as editor:
                self.assertFalse(editor._saturated_expression('K[F[]]'))
                self.assertTrue(editor._saturated_expression('[F[]][F[]]:[F[a]]'))

    def rows(self, lines, *, search=False):
        cache = self.editor.DocumentCache()
        cache.saturated_search = search
        cache.uniform_search = False
        numbers = [str(i+1) for i in range(len(lines))]
        return self.editor.run_document(lines, numbers, cache=cache, seconds=1 if search else 0)['rows']

    def test_search_and_badge_use_the_same_vocabulary(self):
        for names, goal, saturated in (
            ('a, K(,)', 'K[P[]][P[a]]', True),
            ('a, K(,), P()', 'K[P[]][P[a]]', False),
            ('a', '[F[]][F[]]:[F[a]]', False),
        ):
            with self.subTest(names=names, goal=goal):
                rows = self.rows(['Theory R', 'Formulators ' + names, 'Axiom ' + goal,
                                  'Theorem ' + goal, 'Prove @4'], search=True)
                self.assertEqual(rows[3]['expressionStructure']['saturated'], saturated)
                self.assertEqual(bool(rows[3].get('saturation')), not saturated)
                self.assertEqual(rows[4]['status'], 'ok' if saturated else 'miss', rows[4]['message'])

    def test_complete_child_argument_inherits_its_fixed_names(self):
        for names in (('K[]',), ('K[]', 'P[]')):
            with self.subTest(names=names):
                parent = self.ada.argument(auto_declare=False)
                parent.assume(*names)
                child = self.ada.argument(parent, auto_declare=False)
                child.assume('K[P[]]')
                child.end()
                self.assertEqual(child.isSaturated(), 'P[]' not in names)

    def test_qed_checks_an_explicit_selection_in_the_inherited_scope(self):
        # QED alone selects an earlier axiom. No preceding conclusion in the
        # child can carry a warning for this selection.
        for names, saturated in (('K(), L()', True), ('K(), L(), P()', False)):
            with self.subTest(names=names):
                rows = self.rows(['Theory R', 'Formulators ' + names, 'Axiom K[L[P[]]]',
                                  'Proof', 'QED K[L[P[]]]'])
                self.assertTrue(all(r['status'] == 'ok' for r in rows))
                self.assertEqual(rows[3]['expressionStructure']['saturated'], saturated)
                self.assertEqual(rows[4]['expressionStructure']['saturated'], saturated)
                self.assertEqual(bool(rows[4].get('saturation')), not saturated)
                self.assertFalse(rows[4].get('structureIncomplete'))

    def test_named_replacement_and_result_use_the_same_scope(self):
        for names, saturated in (('a, K()', True), ('a, K(), P()', False)):
            with self.subTest(names=names):
                rows = self.rows(['Theory R', 'Formulators ' + names, 'Axiom [F[]]:[F[a]]',
                                  'Proof', 'Deduce by @3 with [t][F[t]]%[K[P[]]]', 'QED'])
                self.assertTrue(all(r['status'] == 'ok' for r in rows))
                for row in rows[-2:]:
                    self.assertEqual(row['expressionStructure']['saturated'], saturated)
                    self.assertEqual(bool(row.get('saturation')), not saturated)

    def test_unused_replacements_even_when_the_result_is_cited(self):
        # The second rule can return the conditional by citation. In both
        # rules F is unused, so the formal transcript cannot identify W.
        for rule in ('[F[]]:[P[a]]', '[F[]][P[a]]:[P[a]]'):
            transcripts = []
            for body, saturated in (('P[t]', True), ('R[t][]', False)):
                with self.subTest(rule=rule, body=body):
                    request = '[t][F[t]]%[' + body + ']'
                    proof = self.ada.argument(auto_declare=False)
                    proof.assume('a', 'P[]', 'R[][]')
                    source = proof.assume(rule)
                    proof.deduce(source, request)
                    transcripts.append(proof())
                    self.assertEqual(self.ada.order(proof()), 0)
                    self.assertEqual(proof.isSaturated(), saturated)
                    rows = self.rows(['Theory R', 'Formulators a, P(), R(,)', 'Axiom ' + rule,
                                      'Proof', 'Deduce by @3 with ' + request, 'QED'])
                    self.assertTrue(all(r['status'] == 'ok' for r in rows))
                    self.assertTrue(rows[4]['expressionStructure']['saturated'])
                    self.assertEqual(bool(rows[4].get('saturation')), not saturated)
                    # Attribute a bad replacement to its deduction just once.
                    # Closing this proof does not supply another replacement.
                    self.assertFalse(rows[5].get('saturation'))
                    self.assertFalse(any(row.get('structureIncomplete') for row in rows))
            self.assertEqual(transcripts[0], transcripts[1])

    def test_embedded_deduction_keeps_its_replacement(self):
        parent = self.ada.argument(auto_declare=False)
        parent.assume('a', 'P[]', 'R[][]')
        rule = parent.assume('[F[]][P[a]]:[P[a]]')
        child = self.ada.argument(parent, auto_declare=False)
        child.deduce(rule, '[t][F[t]]%[R[t][]]')
        child.end()
        parent.deduce(self.ada.close(child))
        self.assertEqual(self.ada.order(parent()), 0)
        self.assertFalse(child.isSaturated())
        self.assertFalse(parent.isSaturated())

    def test_rewrite_distinguishes_argument_slots_from_unused_empty_slots(self):
        for value, saturated in (('P[]', True), (self.ada.abstract(('t',), 'P[t]'), True),
                                 (self.ada.abstract(('t',), 'R[t][]'), False)):
            with self.subTest(value=value):
                proof = self.ada.argument(auto_declare=False)
                proof.assume('a', 'P[]', 'R[][]')
                rule = proof.assume('[F[]]:[P[a]]')
                self.assertEqual(proof.rewrite(self.ada.use(rule, value)), '[P[a]]')
                self.assertEqual(proof.isSaturated(), saturated)


if __name__ == '__main__':
    main()
