"""Cole's search order, independent replay and anonymous editor boundary."""
from contextlib import ExitStack
import importlib
from time import monotonic
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime, source


class Cole(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / 'public/editor/index.html').read_text()
        assert source(html, 'cole-source') == (ROOT / 'src/search/ada_cole.py').read_text()
        cls.editor = stack.enter_context(runtime(html))
        cls.ada = cls.editor.ada
        cls.cole = importlib.import_module('ada_cole')
        cls.leo = importlib.import_module('ada_search')
        cls.anna = importlib.import_module('ada_anna')
        cls.team = importlib.import_module('ada_cooperate')

    def problem(self, *, symbols='PQRS', given=True, shortcut=False):
        self.ada.notebook(printing=False, mode='console')
        theory = self.ada.argument(name='Example', theme='theory', dialect='original')
        for token in ['a', *(p+'[]' for p in symbols)]:
            theory.assume(token)
        if given:
            theory.assume(symbols[0]+'[a]')
        if shortcut:
            theory.assume(f'[x][{symbols[0]}[x]]:[{symbols[-1]}[x]]')
        for p, q in zip(symbols, symbols[1:]):
            theory.assume(f'[x][{p}[x]]:[{q}[x]]')
        return self.ada.argument(theory, theme='fitch', dialect='original')

    def search(self, trial, goal, seconds=2, **options):
        request = self.ada.exp(goal)
        row, alternatives = {}, []
        plan = self.cole.propose(trial, request, (), row, seconds, similar=False, pattern=None,
                                 max_depth=32, max_attempts=4096,
                                 record_alternate=alternatives.append, **options)
        if plan:
            self.assertTrue(self.editor._reuse_proof(trial._branch(), request, plan))
            self.assertEqual(row['economy']['engineVersion'], 1)
            self.assertEqual(row['economy']['selected_count'], self.leo.cost(plan)[0])
            if not self.leo.cost(plan)[0]:
                self.assertEqual(row['economy']['strategy_tree'],
                                 [{'strategy': 'Direct proof', 'children': []}])
                self.assertEqual(row['economy']['route'], 'reuse')
            self.assertTrue(alternatives)
            for other in alternatives:
                self.assertTrue(self.editor._reuse_proof(trial._branch(), request, other))
        else:
            self.assertFalse(row)
            self.assertFalse(alternatives)
        self.assertFalse(trial._steps)
        return plan

    def test_zero_and_one_application_finish_before_deepening(self):
        with patch.object(self.cole, '_candidate', wraps=self.cole._candidate) as probe, \
                patch.object(self.leo, '_search_anonymous', side_effect=AssertionError):
            trial = self.problem(shortcut=True)
            self.assertEqual(self.leo.cost(self.search(trial, '[P[a]]')), (0, 0))
            probe.assert_not_called()
            self.assertEqual(self.leo.cost(self.search(trial, '[S[a]]')), (1, 1))
            self.assertEqual({call.args[3] for call in probe.call_args_list}, {2})

    def test_increasing_rounds_keep_names_hidden_and_replay_after_renaming(self):
        problems = []
        for names in ('PQRS', 'XBAY'):
            with patch.object(self.cole, '_candidate', wraps=self.cole._candidate) as probe, \
                    patch.object(self.leo, '_search_anonymous', side_effect=AssertionError):
                trial = self.problem(symbols=names)
                goal = f'[[z][{names[0]}[z]]:[{names[-1]}[z]]]'
                self.assertEqual(self.leo.cost(self.search(trial, goal)), (3, 3))
                first = probe.call_args_list[0].args
                problems.append((tuple(first[0]._available()), first[1]))
                levels = [call.args[3] for call in probe.call_args_list]
                self.assertEqual(levels, sorted(levels))
                self.assertEqual(set(levels), {2, 3, 5})
        self.assertEqual(problems[0], problems[1])

    def test_advice_changes_only_order_within_each_round(self):
        methods = {self.leo._LocalPlans.solve, self.leo._CombiningSearch.solve,
                   self.leo._WithTheorems.solve, self.leo._transport_search}
        advice = {'_transport_search': (0, 0), 'other': (0, 0)}
        with patch.object(self.cole, '_candidate', return_value=None) as probe:
            self.cole._rounds(self.problem(), self.ada.exp('[[x][P[x]]:[S[x]]]'),
                              {}, monotonic()+1, 5, 512, None, advice)
        calls = probe.call_args_list
        self.assertEqual([c.args[3] for c in calls], [2]*4+[3]*4+[5]*4)
        self.assertLessEqual(sum(c.args[4] for c in calls), 512)
        for i in range(0, len(calls), 4):
            self.assertEqual(calls[i].args[2], self.leo._transport_search)
            self.assertEqual({c.args[2] for c in calls[i:i+4]}, methods)

    def test_zero_budget_and_failed_preview_keep_the_fallback_bounded(self):
        trial = self.problem()
        with patch.object(self.cole, '_candidate', side_effect=self.ada._SearchLimit) as probe, \
                patch.object(self.anna, '_local_joins', side_effect=self.ada._SearchLimit), \
                patch.object(self.leo, '_search_anonymous', wraps=self.leo._search_anonymous) as fallback:
            self.assertIsNone(self.search(trial, '[Q[a]]', 0))
            probe.assert_not_called()
            fallback.assert_not_called()
            self.assertTrue(self.search(trial, '[Q[a]]'))
            self.assertTrue(probe.called)
            self.assertEqual(fallback.call_count, 1)
            self.assertTrue(1 < fallback.call_args.args[4] <= 2)
            self.assertTrue(2048 < fallback.call_args.kwargs['max_attempts'] < 4096)

    def test_no_proof_from_missing_evidence_or_unsupported_priority(self):
        trial = self.problem(given=False)
        self.assertIsNone(self.search(trial, '[Q[a]]', .2, nearby=(self.ada.exp('P[a]'),),
                                      advice={'_LocalPlans.solve': (0, 0)}))

    def test_mixed_team_can_replay_a_cole_contribution_and_credit_combination(self):
        trial = self.problem()
        request = self.ada.exp('[Q[a]][R[a]]')
        entries = []
        for i, engine in enumerate((self.cole, self.anna)):
            plan, entry = self.team.advise(
                trial._branch(), request, engine.propose, 2, dict(index=i, count=2), {},
                max_depth=32, max_attempts=4096)
            self.assertIsNone(plan)
            self.assertTrue(entry)
            entries.append(entry)
        row = {}
        plan, entry = self.team.advise(
            trial._branch(), request, self.cole.propose, 2,
            dict(index=0, count=2, shared=entries, finish=True), row,
            max_depth=32, max_attempts=4096)
        self.assertIsNone(entry)
        self.assertTrue(self.editor._reuse_proof(trial._branch(), request, plan))
        self.assertEqual(row['economy']['contributors'], 2)
        self.assertEqual(row['economy']['engineVersion'], 1)

    def test_editor_records_cole_and_separates_search_from_verification(self):
        lines = ['Theory Example', 'Formulators P(), Q(), a', 'Axiom P(a)',
                 'Axiom For any x, if P(x) then Q(x)', 'Theorem Q(a)', 'Prove @5']
        for seconds in (0, 2):
            self.ada.notebook(printing=False, mode='console')
            cache = self.editor.DocumentCache()
            cache.search_engine = 'cole'
            with patch.object(self.cole, 'propose', wraps=self.cole.propose) as finder:
                row = self.editor.run_document(lines, list('123456'), seconds=seconds, cache=cache)['rows'][-1]
            if seconds:
                self.assertEqual(row['status'], 'ok')
                self.assertEqual(row['economy']['engine'], 'cole')
                self.assertEqual(row['economy']['engineVersion'], 1)
                self.assertGreaterEqual(row['economy']['searchMillis'], 0)
                self.assertTrue(row['economy']['strategy_tree'])
            else:
                finder.assert_not_called()
                self.assertNotEqual(row['status'], 'ok')


if __name__ == '__main__':
    main(verbosity=2)
