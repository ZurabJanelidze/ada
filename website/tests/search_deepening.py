"""Run the editor's automatic search and replay with python3 -B tests/search_deepening.py."""
from contextlib import ExitStack
import sys
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime


class SearchDeepening(TestCase):
    engines = ('leo', 'anna', 'cole', 'lisa', 'jake', 'tess')

    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        cls.editor = stack.enter_context(runtime(html, kernel='60'))

    def chain(self, length):
        ada = self.editor.ada
        ada.notebook(printing=False, mode='console')
        theory = ada.argument(name='Chain', theme='theory', dialect='original')
        for i in range(length + 1):
            theory.assume(f'P{i}[]')
            theory.assume(f'f{i}[]')
        theory.assume('a')
        theory.assume('P0[f0[a]]')
        # Each intermediate term is absent from both the given fact and the
        # goal. A search restricted to the terms in those two cannot shortcut
        # the chain by repeatedly applying rules to the same argument.
        for i in range(length):
            theory.assume(f'[x][P{i}[f{i}[x]]]:[P{i+1}[f{i+1}[x]]]')
        branch = ada.argument(theory, theme='fitch', dialect='original')
        return branch, ada.exp(f'[P{length}[f{length}[a]]]')

    def search(self, engine, branch, goal, seconds):
        report = self.editor._DocumentBudget(None)
        report.memory = self.editor.DocumentCache()
        report.memory.search_engine = engine
        row = {}
        answer = self.editor._search_goal(branch, goal, (), row, seconds, '1.1', report,
                                          False, None, True)
        return answer, row

    def test_search_beyond_32_applications_and_independent_replay(self):
        for engine in self.engines:
            with self.subTest(engine=engine):
                branch, goal = self.chain(36)
                answer, row = self.search(engine, branch, goal, 30)
                self.assertEqual(answer, goal)
                self.assertEqual(row['economy']['engine'], engine)
                recipe = self.editor._proof_recipe(branch, 0)
                fresh, expected = self.chain(36)
                with patch.dict(sys.modules, {'ada_search': None}):
                    self.assertTrue(self.editor._reuse_proof(fresh, expected, recipe))

    def test_no_applicable_rule_finishes_without_a_timeout_or_a_step(self):
        for engine in self.engines:
            with self.subTest(engine=engine):
                branch, _ = self.chain(0)
                # The only fact is P0(f0(a)), and there are no rules.
                goal = self.editor.ada.exp('[P0[a]]')
                answer, row = self.search(engine, branch, goal, 5)
                self.assertFalse(answer)
                self.assertFalse(branch._steps)
                self.assertFalse(row.get('checkedSteps'))


if __name__ == '__main__':
    main()
