"""End-to-end tests of the actual incremental worker, including branch rollback."""
from unittest import TestCase, main
from search_separation import ROOT, runtime


class EditorGoals(TestCase):
    @classmethod
    def setUpClass(cls):
        worker = runtime((ROOT/'public/editor/index.html').read_text(encoding='utf-8'), kernel='61')
        cls.engine = worker.__enter__()
        cls.addClassCleanup(worker.__exit__, None, None, None)

    def setUp(self):
        self.engine.ada.notebook(printing=False, mode='console')
        self.cache = self.engine.DocumentCache()

    def check(self, steps, *, budget=0):
        lines = ['Theory A', 'Formulators a, P(), Q(), R()', 'Axiom If P(a) then Q(a)',
                 'Proof', 'Assume P(a)', *steps, 'QED']
        numbers = [str(i) for i in range(1, len(lines) + 1)]
        data = self.engine.run_document(lines, numbers, cache=self.cache, seconds=budget)
        return data['rows'], str(self.cache.run.frame.arg())

    def test_goal_edits_roll_back_comments_and_child_proofs(self):
        for target in ['Q', 'R', 'P', 'Q', 'R']:
            with self.subTest(target=target):
                rows, transcript = self.check(['Goal '+target+'(a)', 'Prove @6'], budget=1)
                self.assertEqual(rows[5]['status'], 'note')
                if target == 'R':
                    self.assertEqual(rows[6]['status'], 'miss')
                    self.assertNotIn('#', transcript)
                else:
                    self.assertEqual(rows[-1]['status'], 'ok')
                    self.assertEqual(transcript.count('#'), 1)
                    self.assertIn('#['+target+'[a]]@[', transcript)
        self.assertEqual(self.cache.reused, 5)

    def test_selecting_a_component_only_retrieves_the_expression(self):
        row, transcript = self.check(['Goal R(a); Q(a)\ufe01', 'Prove @6#2'], budget=1)
        self.assertEqual(row[-1]['value'], '[[P[a]]:[Q[a]]]')
        self.assertIn('#[R[a]][Q[a]]', transcript)
        rows, _ = self.check(['Goal R(a); Q(a)\ufe01', 'Conclude @6#1'])
        self.assertNotEqual(rows[-2]['status'], 'ok')

    def test_unproved_goal_after_valid_conclusion(self):
        rows, transcript = self.check(['Conclude P(a)', 'Goal R(a)'])
        self.assertIn(':[P[a]]#[R[a]]', transcript)
        self.assertEqual(rows[-1]['value'], '[[P[a]]:[P[a]]]')

    def test_expression_recognition_tracks_only_discarded_words(self):
        rows, _ = self.check(['Goal clearly Q(a) indeed\ufe01', 'Conclude P(a)'])
        self.assertEqual(rows[5]['value'], '[Q[a]]')
        self.assertEqual(rows[5]['ignoredProse'], [('clearly Q(a) indeed', 'Q(a)')])


if __name__ == '__main__':
    main()
