"""Exercise v55's fixed-name history in the actual bundled incremental checker."""
from contextlib import ExitStack
from unittest import TestCase, main

from search_separation import ROOT, runtime, source


class EditorKernelHistory(TestCase):
    @classmethod
    def setUpClass(cls):
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        html = html.replace(source(html, 'ada-source'), source(html, 'ada-source-v55'), 1)
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime(html))

    def setUp(self):
        self.editor.ada.notebook(printing=False, mode='console')

    def check(self, cache, declarations, gap):
        lines = ['Theory T', 'Formulators P(), a']
        if gap:
            lines.append('Theorem P(a)')
        lines.extend([declarations, 'Proof', 'Let x be such that P(x)', 'Conclude P(x)', 'QED'])
        data = self.editor.run_document(lines, list(map(str, range(1, len(lines)+1))),
                                        cache=cache, seconds=0)
        self.assertEqual(data['rows'][-1]['status'], 'ok')
        self.assertEqual(bool(cache.draft), gap)
        arg = cache.run.frame.arg
        return arg(), data['rows'][-1]['value'], set(arg._fixed_tokens.history.literals.local)

    def test_removing_declarations_matches_a_cold_check(self):
        for gap in (False, True):
            with self.subTest(gap=gap):
                cache = self.editor.DocumentCache()
                previous = self.check(cache, 'Formulators x₁, x₂', gap)
                self.assertIn('x₁', previous[2])
                for line in ('Formulators y', 'Formulators x₂', 'Formulators x₁, x₂'):
                    current = self.check(cache, line, gap)
                    self.assertEqual(cache.reused, 2 + int(gap))
                    self.assertEqual(current, self.check(self.editor.DocumentCache(), line, gap))

    def test_borrowed_claim_cannot_reserve_a_spelling_in_its_own_proof(self):
        e = self.editor
        parent = e.ada.argument(auto_declare=True)
        # Two different arities occupy one literal spelling. The lengths
        # of the token and literal indexes cannot be used interchangeably.
        parent.assume('P[]', 'x', 'x[]')
        sizes = tuple(len(t.local) for t in e._proof_indexes(parent))
        e._draft_record(parent, e.ada.exp('[x₁][P[x₁]]'), '3')
        child = e.ada.argument(parent)
        history = child._fixed_tokens.history
        self.assertEqual(e.ada._proof_spelling('x', (), set(), {}, history), 'x₂')
        e._limit_proof_indexes(child, sizes)
        self.assertNotIn('x₁', child._fixed_tokens)
        self.assertNotIn('x₁', history.literals)
        self.assertEqual(e.ada._proof_spelling('x', (), set(), {}, history), 'x₁')
        self.assertIn('x₁', parent._fixed_tokens.history.literals)


if __name__ == '__main__':
    main()
