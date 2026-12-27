"""Offline cooperative searches against the editor's bundled ADA kernel."""
from contextlib import ExitStack
import importlib
import json
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime


class Cooperation(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime((ROOT / 'public/editor/index.html').read_text()))
        cls.ada = cls.editor.ada
        cls.leo = importlib.import_module('ada_search')
        cls.anna = importlib.import_module('ada_anna')
        cls.cole = importlib.import_module('ada_cole')
        cls.lisa = importlib.import_module('ada_lisa')
        cls.jake = importlib.import_module('ada_jake')
        cls.iris = importlib.import_module('ada_iris')
        cls.team = importlib.import_module('ada_cooperate')

    def problem(self, *, premise=True, symbols='PQRS'):
        p, q, r, s = symbols
        self.ada.notebook(printing=False, mode='console')
        theory = self.ada.argument(name='Example', theme='theory', dialect='original')
        for token in ['a', p+'[]', q+'[]', r+'[]', s+'[]']:
            theory.assume(token)
        if premise:
            theory.assume(p+'[a]')
        theory.assume(f'[x][{p}[x]]:[{q}[x]]')
        theory.assume(f'[x][{p}[x]]:[{r}[x]]')
        theory.assume(f'[x][{q}[x]][{r}[x]]:[{s}[x]]')
        return self.ada.argument(theory, theme='fitch', dialect='original')

    def run_lane(self, context, goal, index, shared=(), *, engine=None, finish=False, turn=0):
        engine = engine or self.leo
        report = {}
        proof, contribution = self.team.advise(
            context._branch(), self.ada.exp(goal), engine.propose, 1.2,
            dict(index=index, count=2, round=turn, shared=list(shared), finish=finish),
            report, max_depth=32, max_attempts=4096)
        if proof:
            self.assertTrue(self.editor._reuse_proof(context._branch(), self.ada.exp(goal), proof))
            self.assertIsNone(contribution)
        else:
            self.assertNotIn('economy', report)
        return proof, json.loads(json.dumps(contribution)), report.get('economy')

    def contributions(self, context, goal, engine):
        shared = []
        for index in range(2):
            proof, entry, _ = self.run_lane(context, goal, index, engine=engine)
            self.assertIsNone(proof)
            self.assertEqual(entry['lane'], index)
            self.assertTrue(entry['recipe'])
            shared.append(entry)
        self.assertNotEqual(shared[0]['goal'], shared[1]['goal'])
        return shared

    def test_joint_application_and_conjunction_in_outer_and_child_scopes(self):
        for engine in (self.leo, self.anna, self.cole, self.lisa, self.jake):
            for goal, count in [('[S[a]]', 3), ('[Q[a]][R[a]]', 2),
                                ('[[x][P[x]]:[S[x]]]', 3), ('[[x][P[x]]:[Q[x]][R[x]]]', 2)]:
                with self.subTest(engine=engine.__name__, goal=goal):
                    context = self.problem(premise='[x]' not in goal)
                    shared = self.contributions(context, goal, engine)
                    shared.reverse()
                    proof, _, score = self.run_lane(context, goal, 0, shared, engine=engine, turn=1)
                    self.assertTrue(proof)
                    self.assertEqual(score['contributors'], 2)
                    self.assertEqual(score['selected_count'], count)
                    self.assertEqual(self.leo.cost(proof), (score['selected_count'], score['selected_depth']))
                    self.assertEqual(score.get('engineVersion'), {self.anna: 4, self.cole: 1, self.lisa: 1, self.jake: 1}.get(engine))
                    self.assertEqual(score['strategy_tree'][0]['children'],
                                     shared[0]['tree'] + shared[1]['tree'])
                    self.assertEqual(context._steps, [])

    def test_tess_keeps_premises_together_even_with_complete_shared_work(self):
        html = (ROOT / 'public/editor/index.html').read_text()
        with runtime(html, kernel='60') as e:
            self.editor, self.ada = e, e.ada
            self.leo = importlib.import_module('ada_search')
            self.team = importlib.import_module('ada_cooperate')
            tess = importlib.import_module('ada_tess')
            context = self.problem()
            goal = '[S[a]]'
            shared = self.contributions(context, goal, self.leo)
            with patch.object(self.team, '_open', side_effect=AssertionError('Tess split the goal')):
                for index, parts, finish in [(0, [], False), (1, shared[:1], False), (0, shared, True)]:
                    proof, entry, score = self.run_lane(context, goal, index, parts,
                                                        engine=tess, turn=len(parts), finish=finish)
                    self.assertTrue(proof)
                    self.assertIsNone(entry)
                    self.assertNotIn('contributors', score)
                    self.assertEqual(score['engineVersion'], 1)
                    self.assertEqual(score['selected_count'], 2)
                    self.assertEqual(score['simultaneous'], 1)
            self.assertFalse(context._steps)

    def test_iris_solves_the_whole_goal_even_with_complete_shared_work(self):
        context = self.problem()
        goal = '[Q[a]][R[a]]'
        shared = self.contributions(context, goal, self.jake)
        with patch.object(self.team, '_open', side_effect=AssertionError('Iris split the goal')), \
                patch.object(self.jake, 'propose', side_effect=AssertionError('Iris called Jake')):
            for index, parts, finish in [(0, [], False), (1, shared[:1], False), (0, shared, True)]:
                with self.subTest(index=index, shared=len(parts), finish=finish):
                    proof, contribution, score = self.run_lane(
                        context, goal, index, parts, engine=self.iris, turn=len(parts), finish=finish)
                    self.assertTrue(proof)
                    self.assertIsNone(contribution)
                    self.assertNotIn('contributors', score)
                    self.assertEqual(score['engineVersion'], 2)
                    self.assertEqual(score['representation'], 'compressed')
                    self.assertEqual(self.leo.cost(proof), (score['selected_count'], score['selected_depth']))
        self.assertFalse(context._steps)

    def test_mixed_engines_search_whole_goal_then_share_checked_steps(self):
        context = self.problem()
        goal = '[S[a]]'
        parts = []
        for index, engine in enumerate((self.anna, self.cole)):
            row = {}
            proof, part = self.team.advise(
                context._branch(), self.ada.exp(goal), engine.propose, 2,
                dict(index=index, count=2, whole=True), row, max_depth=32, max_attempts=4096)
            self.assertIsNone(part)
            self.assertTrue(self.editor._reuse_proof(context._branch(), self.ada.exp(goal), proof))
            _, contribution, _ = self.run_lane(context, goal, index, engine=engine)
            parts.append(contribution)
        proof, _, score = self.run_lane(context, goal, 1, parts, engine=self.cole, turn=1)
        self.assertTrue(proof)
        self.assertEqual((score['engineVersion'], score['contributors']), (1, 2))
        self.assertFalse(context._steps)

    def test_wrong_scope_and_tampered_steps_are_not_premises(self):
        good = self.problem()
        goal = '[S[a]]'
        shared = self.contributions(good, goal, self.leo)
        missing = self.problem(premise=False)
        # Even completely valid recipes for a different scope are unusable
        # here. Their input P(a) is not among this argument's premises.
        self.assertEqual(self.run_lane(missing, goal, 0, shared, finish=True, turn=2),
                         (None, None, None))
        for entry in shared:
            entry['recipe'] = [['restate', entry['goal']]]
        for entry in shared:
            self.assertFalse(self.team._checked(missing._branch(), self.ada.exp(entry['goal']), entry['recipe']))
        proof, contribution, _ = self.run_lane(missing, goal, 0, shared, finish=True, turn=2)
        self.assertIsNone(proof)
        self.assertIsNone(contribution)
        self.assertEqual(missing._steps, [])

    def test_anonymous_work_and_new_lane_uses_another_lanes_result(self):
        context = self.problem()
        shared = self.contributions(context, '[S[a]]', self.leo)
        renamed = self.problem(symbols='ABCD')
        self.assertEqual(shared, self.contributions(renamed, '[D[a]]', self.leo))
        # A single contribution leaves a second rule input to be found.
        proof, _, score = self.run_lane(renamed, '[D[a]]', 1, shared[:1], finish=True, turn=2)
        self.assertTrue(proof)
        self.assertEqual(score['contributors'], 2)
        self.assertEqual(score['selected_count'], 3)

    def test_redistributed_subgoal_and_original_display_vocabulary(self):
        context = self.problem(premise=False)
        goal = '[[x][P[x]]:[S[x]]]'
        seen = []
        self.leo.set_search_observer(seen.append)
        try:
            _, first, _ = self.run_lane(context, goal, 1)
            _, second, _ = self.run_lane(context, goal, 0, [first], turn=1)
        finally:
            self.leo.set_search_observer(None)
        self.assertNotEqual(first['goal'], second['goal'])
        self.assertIn(goal, seen)
        self.assertTrue(any('Q[' in item for item in seen))
        self.assertTrue(any('R[' in item for item in seen))
        self.assertFalse(any(0xe000 <= ord(c) < 0xf900 for item in seen for c in item))
        proof, _, score = self.run_lane(context, goal, 0, [first, second], finish=True, turn=2)
        self.assertTrue(proof)
        self.assertEqual(score['contributors'], 2)

    def test_no_work_preserves_normal_first_lane_and_diversifies_others(self):
        priorities = {'_definition_proposals': (0, 1)}
        self.assertIs(self.team._priorities(priorities, 0, 4, 0), priorities)
        plans = [self.team._priorities(priorities, i, 4, 0) for i in range(1, 4)]
        self.assertTrue(all(p['_definition_proposals'] == (0, 1) for p in plans))
        self.assertEqual(len({tuple(p) for p in plans}), 3)
        context = self.problem()
        proof, contribution, _ = self.run_lane(context, '[Q[a]]', 0)
        self.assertTrue(proof)
        self.assertIsNone(contribution)


if __name__ == '__main__':
    main()
