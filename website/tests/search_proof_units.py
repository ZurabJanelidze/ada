"""Proof improvement compares checked argument expressions in hundredths."""
from unittest import TestCase, main

from search_separation import ROOT, runtime


class ProofUnits(TestCase):
    prefix = ['Theory Links', 'Formulators P(), Q(), R(), a, b',
              'Axiom For any x, if P(x) then Q(x)', 'Axiom For any x, if Q(x) then R(x)',
              'Axiom P(a)']

    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')

    def check(self, engine, lines, cache=None, seconds=0, complete=True):
        engine.ada.notebook(printing=False, mode='console')
        numbers = [str(i + 1) for i in range(len(lines))]
        cache = cache or engine.DocumentCache()
        cache.strict_insertion = complete
        rows = engine.run_document(lines, numbers, cache=cache, seconds=seconds)['rows']
        if complete:
            self.assertEqual([r['message'] for r in rows if r['status'] != 'ok'], [])
        return rows

    def test_nested_argument_and_inline_proofs(self):
        lines = self.prefix + [
            'Theorem For any x, if P(x) then R(x)', 'Proof !checking @6',
            'Proof', 'Assume x, P(x)', 'Proof', 'Conclude by @3 with x',
            'Conclude by @4 with x', 'QED', 'QED', 'QED', 'Proof of @6 by @7',
            'Theorem Q(a) by @3 with a', 'Theorem as in @5',
        ]
        for kernel in ('53', '54', '55', '57', '58', '59', '60', '61'):
            with self.subTest(kernel=kernel), runtime(self.html, kernel=kernel) as e:
                self.assertEqual(e._proof_units('[x][x][x[]]'), 6)
                self.assertEqual(e._proof_units('[x][[y][z]]'), 6)
                rows = self.check(e, lines)
                self.assertEqual(rows[6]['proofUnits'], 19)
                self.assertEqual(rows[14]['proofUnits'], 19)
                self.assertEqual(rows[-2]['proofUnits'], 4)
                self.assertEqual(rows[-1]['proofCost'], [0, 0])
                self.assertEqual(rows[-1]['proofUnits'], 4)

    def test_same_deduction_count_different_complexity(self):
        prefix = self.prefix + ['Theorem Q(a)', 'Proof !checking @6']
        with runtime(self.html, kernel='60') as e:
            cache = e.DocumentCache()
            for count, units in ((2, 8), (0, 4)):
                lines = prefix + ['Conclude P(a)'] * count + [
                    'Conclude by @3 with a', 'QED', 'Proof of @6 by @7']
                rows = self.check(e, lines, cache)
                self.assertEqual(rows[6]['proofCost'], [1, 1])
                self.assertEqual(rows[6]['proofUnits'], units)
                self.assertEqual(rows[-2]['proofUnits'], units)
            rows = self.check(e, prefix + ['Conclude by @999', 'QED'], cache, complete=False)
            self.assertNotIn('proofUnits', rows[6])
            self.assertNotIn('proofUnits', rows[-1])

    def test_compact_proof_replays_the_checked_transcript(self):
        with runtime(self.html, kernel='60') as e:
            prefix = self.prefix + ['Theorem R(a)']
            generated = self.check(e, prefix + ['Prove @6'], seconds=3)[-1]
            cache = e.DocumentCache()
            cache.structure_replay = {'8': generated['checkedSteps']}
            lines = prefix + ['Proof !checking @6', 'Prove @6', 'QED', 'Proof of @6 by @7']
            rows = self.check(e, lines, cache)
            self.assertEqual(rows[6]['proofUnits'], generated['proofUnits'])
            self.assertEqual(rows[8]['proofUnits'], generated['proofUnits'])


if __name__ == '__main__':
    main()
