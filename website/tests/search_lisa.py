"""Shared catalogue, per-request scheduling, and independent replay."""
from contextlib import ExitStack
import importlib
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime, source


class MenuSeen(Exception):
    """Stop a test after observing a complete search agenda."""


class Policies(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / 'public/editor/index.html').read_text()
        cls.editor = stack.enter_context(runtime(html))
        cls.ada = cls.editor.ada
        cls.leo = importlib.import_module('ada_search')
        cls.anna = importlib.import_module('ada_anna')
        cls.cole = importlib.import_module('ada_cole')
        cls.lisa = importlib.import_module('ada_lisa')
        cls.catalogue = importlib.import_module('ada_milo_catalogue')
        cls.bundled = source(html, 'lisa-source')

    def context(self, *tokens):
        self.ada.notebook(printing=False, mode='console')
        theory = self.ada.argument(name='Example', theme='theory', dialect='original')
        for t in tokens:
            theory.assume(t)
        return theory

    def attempt(self, module, theory, statement, advice=None):
        trial = self.ada.argument(theory, theme='fitch', dialect='original')
        goal = self.ada.exp(statement)
        report = {}
        recipe = module.propose(trial, goal, (), report, 2, similar=False, pattern=None,
                                max_depth=32, max_attempts=50000, advice=advice)
        self.assertFalse(trial._steps)
        if recipe:
            self.assertTrue(self.editor._reuse_proof(trial, goal, recipe))
        return recipe, report.get('economy')

    def test_shared_methods_and_separate_priorities(self):
        self.assertEqual(self.bundled, (ROOT / 'src/search/ada_lisa.py').read_text())
        self.assertEqual(len(self.catalogue.LABELS), 233)
        local = self.anna._join_methods()
        self.assertEqual(set(local.values()), set(self.catalogue.LABELS[222:227]))
        for method, label in local.items():
            self.assertIn(method.__name__, self.catalogue.METHODS[label])

        # The unsatisfied goal takes every policy past its short opening
        # passes. Observe the menu before any optional reordering by Milo.
        menus = []
        rank = self.leo._prioritise
        def observe(methods, advice):
            if self.leo._branch_proposals in methods:
                menus.append(tuple(methods))
                raise MenuSeen
            return rank(methods, advice)

        for module in (self.leo, self.anna, self.lisa, self.cole, self.anna):
            theory = self.context('P[]', 'Q[]', 'S[]', 'W[]')
            theory.assume('[x][P[x]]:[Q[x]]')
            with patch.object(self.leo, '_prioritise', side_effect=observe), self.assertRaises(MenuSeen):
                self.attempt(module, theory, '[[x][P[x]]:[S[W[x]]]]', {'unused': (6, 0)})
        leo, anna, lisa, cole, again = menus
        self.assertEqual(leo, anna)
        self.assertEqual(anna, cole)
        self.assertEqual(again, anna)
        self.assertTrue(set(local) <= set(leo))
        for method in (self.leo._constructed_proposals, self.leo._expansion_closure_proposals,
                       self.leo._lifting_proposals, self.leo._inferred_witness_proposals,
                       self.leo._scoped_subterms_proposals, self.leo._defined_outputs_proposals):
            self.assertIn(method, leo)
        self.assertCountEqual(leo, lisa)
        self.assertNotEqual(leo[0], self.leo._branch_proposals)
        self.assertEqual(lisa[0], self.leo._branch_proposals)
        self.assertEqual(lisa[1:], tuple(m for m in leo if m != lisa[0]))

    def test_lisa_tries_a_scoped_chain_early_and_checks_it_under_renaming(self):
        for a, b, c in (('Wave', 'Mark', 'See'), ('Blend', 'Ask', 'Go')):
            theory = self.context(a + '[]', b + '[][]', c + '[]')
            theory.assume(f'[u][{a}[u]]:[{c}[u]]')
            theory.assume(f'[u][{c}[u]]:[{b}[u][u]]')
            statement = f'[[x][{a}[x]]:[[{c}[x]]:[{b}[x][x]]]]'
            with patch.object(self.anna, '_scoped_plan', wraps=self.anna._scoped_plan) as first:
                plan, record = self.attempt(self.lisa, theory, statement)
                self.assertTrue(first.called)
                self.assertTrue(plan)
                self.assertEqual(record['engineVersion'], 1)
                self.assertEqual(record['strategy'], 'Scoped rule chaining')
                first.reset_mock()
                _, record = self.attempt(self.anna, theory, statement)
                first.assert_not_called()
                self.assertEqual(record['engineVersion'], 4)

    def test_lisa_opens_a_scope_with_a_predicate_parameter(self):
        theory = self.context('Valid[]', 'Use[][]', 'Box[][][]')
        theory.assume('[[a][F[]][Valid[a]]:[[v][Use[v][Box[i][a][F[i]]]]:[F[v]]]]')
        goal = '[[x][P[]][Valid[x]]:[[y][Use[y][Box[j][x][P[j]]]]:[P[y]]]]'
        plan, record = self.attempt(self.lisa, theory, goal)
        self.assertTrue(plan)
        self.assertEqual(record['strategy'], 'Scoped rule chaining')

    def test_common_agenda_can_replay_a_local_join_from_leo(self):
        theory = self.context('Enabled[]', 'Edge[][]', 'Here[]', 'Done[]', 'a')
        theory.assume('[F[]][Enabled[F[]]]:[[u][Here[u]][F[u]]:[Done[u]]]')
        goal = '[[t][Enabled[Edge[a][]]][Here[t]][Edge[a][t]]:[Done[t]]]'
        # Model advice can prioritise an existing technique. No premise
        # or term for the proof comes from the recommendation.
        local = 'Joining premises in local scopes'
        priority = {label: (0, 0) for label in self.catalogue.METHODS[local]}
        # Several methods may solve this goal. The economy comparison
        # chooses the winner only after successful replay of the plans.
        with patch.object(self.leo, '_record', wraps=self.leo._record) as compare:
            plan, _ = self.attempt(self.leo, theory, goal, priority)
        self.assertTrue(plan)
        candidates = compare.call_args.kwargs['others']
        self.assertIn(local, [label for _, label, _ in candidates])
        self.assertEqual(self.attempt(self.leo, theory, goal.replace('[Here[t]]', ''), priority), (None, None))


if __name__ == '__main__':
    main()
