"""Pattern reuse, engine selection and the checker boundary for Similarly."""
from contextlib import ExitStack
import importlib
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime


class Similarly(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime((ROOT / 'public/editor/index.html').read_text()))

    def step(self, lines, engine='anna', seconds=2):
        self.editor.ada.notebook(printing=False, mode='console')
        cache = self.editor.DocumentCache()
        cache.search_engine = engine
        numbers = list(map(str, range(1, len(lines) + 1)))
        rows = self.editor.run_document(lines, numbers, seconds=seconds, cache=cache)['rows']
        return rows[-2]

    parallel = ['Theory X', 'Formulators P(), Q(), a, b', 'Axiom P(a)', 'Axiom P(b)',
                'Axiom For any x, if P(x) then Q(x)', 'Proof', 'Conclude by @5 with a: Q(a)',
                'Similarly Q(b)', 'QED']
    fresh = ['Theory X', 'Formulators P(), Q(), a', 'Axiom P(a)',
             'Axiom For any x, if P(x) then Q(x)', 'Proof', 'Similarly Q(a)', 'QED']

    def test_reusable_pattern_skips_search(self):
        with patch('ada_anna.propose', side_effect=AssertionError('unnecessary search')):
            step = self.step(self.parallel)
        self.assertEqual((step['status'], step['similarMode']), ('ok', 'replay'))
        self.assertTrue(step['checkedSteps'])
        self.assertNotIn('similarEngine', step)

    def test_missing_pattern_uses_selected_engine(self):
        for name in ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris'):
            with self.subTest(engine=name):
                engine = importlib.import_module('ada_' + ('search' if name == 'leo' else name))
                with patch.object(engine, 'propose', wraps=engine.propose) as propose:
                    step = self.step(self.fresh, name)
                self.assertTrue(propose.called)
                self.assertEqual(step['status'], 'ok', step.get('message'))
                self.assertEqual(step['similarEngine'], name)
                self.assertTrue(step['checkedSteps'])
                self.assertEqual(propose.call_args.kwargs['similar'], name == 'iris')
                self.assertTrue(0 < propose.call_args.args[4] <= 2)

    def test_failed_analogy_cannot_supply_a_missing_hypothesis(self):
        lines = self.parallel.copy()
        lines[3] = 'Axiom P(a)'
        step = self.step(lines)
        self.assertEqual((step['status'], step['similarMode']), ('miss', 'wider'))
        self.assertNotIn('checkedSteps', step)

    def test_reject_unchecked_proposal(self):
        def unsupported(trial, goal, *args, **kwargs):
            return [['restate', str(goal)]]
        with patch('ada_anna.propose', side_effect=unsupported) as propose:
            step = self.step(self.fresh)
        self.assertTrue(propose.called)
        self.assertNotEqual(step['status'], 'ok')
        self.assertNotIn('checkedSteps', step)

    def test_no_search_without_budget(self):
        with patch('ada_anna.propose', side_effect=AssertionError('search disabled')), \
             patch.object(self.editor, '_repeat_pattern', side_effect=AssertionError('search disabled')):
            step = self.step(self.fresh, seconds=0)
        self.assertNotEqual(step['status'], 'ok')


if __name__ == '__main__':
    main()
