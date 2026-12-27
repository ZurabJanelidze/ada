"""A witness can occur twice in a term without duplicating a replacement argument."""
from unittest import TestCase, main

from search_separation import ROOT, runtime


class RepeatedWitness(TestCase):
    lines = [
        'Theory Witness',
        'Formulators Y(), f(,), H()',
        'Axiom For any x, y, if x = y then y = x',
        'Axiom For any x, y, a, b, if x = a, y = b then f(x,y) = f(a,b)',
        'Axiom For any t, we have (H(t) iff (there exists w such that Y(w) and t = f(w,w)))',
        'Theorem For any x, if Y(x) then H(f(x,x))',
        'Prove @6',
    ]

    def check(self, editor, engine, recipe=None):
        editor.ada.notebook(printing=False, mode='console')
        cache = editor.DocumentCache()
        cache.search_engine = engine
        cache.strict_insertion = cache.saturated_search = cache.uniform_search = True
        cache.badge_bound, cache.badge_injection = 1, 0
        numbers = [str(i + 1) for i in range(len(self.lines))]
        if recipe is not None:
            cache.replay_lines = {numbers[-1]: recipe}
            cache.search_lines = set()
        rows = editor.run_document(self.lines, numbers, cache=cache,
                                   seconds=2 if recipe is None else 0)['rows']
        row = rows[-1]
        self.assertEqual(row['status'], 'ok', row.get('message'))
        self.assertTrue(row['checkedSteps'])
        self.assertFalse(row.get('saturation'))
        self.assertEqual(row['replacementGrade'], (1, 0))
        self.assertFalse(any(r.get('pending') or r.get('provisional') for r in rows))
        return row

    def test_repeated_witness_with_identity_maps(self):
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        with runtime(html, kernel='60') as editor:
            for engine, verifier in [('anna', 'tess'), ('tess', 'anna')]:
                with self.subTest(engine=engine):
                    proof = self.check(editor, engine)
                    self.assertEqual(proof['economy']['engine'], engine)
                    self.assertLessEqual(proof['economy']['selected_count'], 8)
                    if engine == 'tess':
                        self.assertEqual(proof['economy']['simultaneous'], 1)
                    # The other engine receives only the recipe in a fresh
                    # document, with no time to search for missing steps.
                    replay = self.check(editor, verifier, proof['checkedSteps'])
                    self.assertEqual(replay['value'], proof['value'])
                    self.assertEqual(replay['checkedSteps'], proof['checkedSteps'])


if __name__ == '__main__':
    main()
