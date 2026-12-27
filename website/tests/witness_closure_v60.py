"""Check v60 witness selection, including the embedded proof used for badges."""
from unittest import TestCase, main

from deduce_kernel_v60 import ada


class WitnessClosure(TestCase):
    def setUp(self):
        ada.notebook(printing=False, mode='console')

    def start(self, rule):
        parent = ada.argument()
        parent.assume('a')
        premise = parent.assume(rule)
        child = ada.argument(parent)
        line = child.conclude(premise)
        return parent, child, line

    def test_explicit_selection_keeps_the_witness_in_the_result_only(self):
        for slots in (1, 2):
            with self.subTest(slots=slots):
                parent, child, line = self.start(':[F' + '[]'*slots + '][F' + '[a]'*slots + ']')
                declaration, fact = ada.components(line)
                steps = child._steps[:]
                self.assertEqual(child.end(declaration, fact), line)
                self.assertEqual(child._steps, steps)
                self.assertEqual(child._closing_selection, ada.N(fact))
                self.assertEqual(ada.order(child._replay_transcript()), 0)
                self.assertEqual(ada.order(child()[:-1]+'@'+line+']'), slots)
                result = parent.conclude(child)
                self.assertTrue(ada.semanticEquivalence(result, line, ('a',)))
                self.assertTrue(parent.isSaturated())
                self.assertEqual(parent.replacementBadge(), 'S0I0')
                self.assertEqual(ada.order(parent()), 0)

    def test_recover_from_a_selected_fact_after_restatement(self):
        parent, child, line = self.start(':[F[]][F[a]]')
        declaration, fact = ada.components(line)
        child.restate(fact)
        self.assertEqual(child.end(), line)
        self.assertEqual(child._closing_selection, ada.N(fact))
        parent.conclude(child)
        self.assertTrue(parent.isSaturated())

    def test_multiple_witnesses_are_recovered_in_first_use_order(self):
        parent, child, line = self.start(':[F[]][G[]][F[a]][G[a]]')
        first, second, fact, other = ada.components(line)
        self.assertEqual(child.end(fact, other), line)
        self.assertEqual(child._closing_selection, ada.N(fact, other))
        parent.conclude(child)
        self.assertTrue(parent.isSaturated())

    def test_do_not_drop_unused_declarations_or_change_the_requested_order(self):
        for rule in (':[F[]]', ':[G[]][F[]][F[a]]', ':[G[]][F[]][F[a]][G[a]]'):
            with self.subTest(rule=rule):
                parent, child, line = self.start(rule)
                self.assertEqual(child.end(*ada.components(line)), line)
                self.assertEqual(child._closing_selection, line)
                self.assertTrue(ada.semanticEquivalence(parent.conclude(child), line, ('a',)))
                self.assertFalse(parent.isSaturated())

    def test_default_empty_and_failed_selections(self):
        _, child, line = self.start(':[F[]][F[a]]')
        with self.assertRaises(ValueError):
            child.end('X[a]')
        self.assertFalse(child._closed)
        self.assertEqual(child.end(), line)
        self.assertIsNone(child._closing_selection)
        _, empty, _ = self.start(':[F[]][F[a]]')
        self.assertEqual(empty.end(ada.N), ada.N)
        self.assertNotIn('@[]', empty._replay_transcript())

    def test_existing_nullary_transcripts_are_stable(self):
        _, child, line = self.start(':[x]')
        self.assertEqual(child.end(*ada.components(line)), line)
        self.assertEqual(child._closing_selection, line)


if __name__ == '__main__':
    main()
