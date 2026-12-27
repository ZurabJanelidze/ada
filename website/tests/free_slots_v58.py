"""Check v58 proof provenance and the free-slot convention in the built editor."""
from contextlib import ExitStack
from unittest import TestCase, main
from search_separation import ROOT, runtime, source


class FreeSlotBadge(TestCase):
    kernel = '58'

    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / 'public/editor/index.html').read_text()
        cls.editor = stack.enter_context(runtime(html.replace(
            source(html, 'ada-source'), source(html, 'ada-source-v' + cls.kernel), 1)))
        cls.ada = cls.editor.ada

    def setUp(self):
        self.ada.notebook(printing=False, mode='console')

    def check(self, lines, cache=None, seconds=0):
        numbers = [str(i+1) for i in range(len(lines))]
        rows = self.editor.run_document(lines, numbers, seconds=seconds, cache=cache)['rows']
        self.assertEqual([r.get('message') for r in rows if r['status'] != 'ok'], [])
        return rows

    def test_actual_inputs_control_the_badges(self):
        # Identical statements and repeated actual values cannot identify the map.
        for token, args, replacement, fs, standard in [
                ('F(,)', 'a,a', 'M(,)', True, True),
                ('F(,)', 'a,a', '(x,y) ↦ (M(x,y))', False, True),
                ('F(,)', 'a,a', '(x,y) ↦ (M(y,x))', False, False),
                ('F()', 'a', 'M(,)', True, False),
                ('F()', 'a', '(x) ↦ (M(x,x))', False, False),
                ('F()', 'a', 'M(a,a)', True, True),
                ('F(,,)', 'a,a,a', 'M(,)', False, True)]:
            with self.subTest(replacement=replacement, args=args):
                rows = self.check(['Theory R', 'Formulators a, M(,)',
                                   f'Axiom For any {token}, F({args})', 'Theorem M(a,a)', 'Proof',
                                   f'Conclude by @3 with {replacement}: M(a,a)', 'QED'])
                self.assertIs(rows[5]['freeSlots'], fs)
                self.assertIs(rows[5]['standard'], standard)
                self.assertFalse(rows[5].get('structureIncomplete'))

    def test_staged_proof_uses_checked_operations(self):
        # A draft pass may copy the strict result with no further applications.
        # Inspecting the copied conclusion would give it both badges.
        lines = ['Theory R', 'Formulators a, b, M(,)', 'Axiom For any F(,), F(a,b)',
                 'Theorem M(b,a)', 'Prove @4']
        cache = self.editor.DocumentCache()
        cache.search_lines = set()
        cache.structure_replay = {'5': [['apply', '[F[][]]:[F[a][b]]',
                                         [dict(parameters=['x','y'], body='M[y][x]')], []]]}
        row = self.check(lines, cache)[-1]
        self.assertIn('ada.abstract', row['pythonProof'])
        self.assertFalse(row['freeSlots'])
        self.assertFalse(row['standard'])

    def test_standard_search_still_excludes_unary_duplication(self):
        ada, editor = self.ada, self.editor
        fixed = {'M[][]', 'a'}
        def instantiate():
            return ada._instantiate_inference(ada.exp('[F[]]:[F[a]]'), ['M[][]'], fixed, set(fixed))
        self.assertEqual(instantiate(), ':[M[a][a]]')
        with editor._proposal_scope((False, True)):
            with self.assertRaises(editor._NonUniform):
                instantiate()
        self.assertEqual(instantiate(), ':[M[a][a]]')

    def test_nested_template_and_binding_sensitive_diagnostics(self):
        fixed = ('a', 'b', 'slot', 'M[][]', 'P[]', 'Q[]')
        for rule, value in [('[F[][]]:[F[a][b]]', 'M[P[]][Q[]]'),
                            ('[F[]]:[F[a]]', '[B[]][B[b]]:[B[]]'),
                            ('[F[]]:[F[a]]', '[B[]][B[slot]]:[B[]]'),
                            ('[F[]]:[F[a]]', '[P[]]:[P[b]]')]:
            arg = self.ada.argument()
            arg.assume(*fixed)
            given = arg.assume(rule)
            start = len(arg._steps)
            statement = arg.conclude(given, value)
            row = dict(kind='conclude', status='ok', value=str(statement))
            self.editor._uniform_diagnostics(row, arg, start, fixed, '', None, [])
            self.assertTrue(row['freeSlots'])
            self.assertTrue(row['standard'])
            self.assertFalse(any(row.get(k) for k in ('saturation', 'uniformity', 'structureIncomplete')), row)

    def test_plain_template_and_explicit_identity_use_different_evidence(self):
        for value, expected in [('M[][]', True), (('M[][]', [1,2]), False)]:
            proof = self.ada.argument()
            fixed = ('a','b','M[][]')
            proof.assume(*fixed)
            rule = proof.assume('[F[][]]:[F[a][b]]')
            start = len(proof._steps)
            self.assertEqual(proof.conclude(rule, value), '[M[a][b]]')
            row = dict(kind='conclude', status='ok', value='[M[a][b]]')
            self.editor._uniform_diagnostics(row, proof, start, fixed, '', None, [])
            self.assertTrue(row['standard'])
            self.assertIs(row['freeSlots'], expected)
            self.assertIs(proof.freeSlotsOnly(), expected)


if __name__ == '__main__':
    main()
