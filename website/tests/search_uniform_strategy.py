"""Uniform candidate selection and template generation in all interactive engines."""
import importlib
from contextlib import ExitStack
from unittest import TestCase, main

from search_separation import ROOT, runtime


class UniformStrategies(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime((ROOT / 'public/editor/index.html').read_text()))
        cls.ada = cls.editor.ada
        cls.engines = tuple(importlib.import_module('ada_' + name)
                            for name in ('search', 'anna', 'cole', 'lisa', 'jake', 'iris'))
        cls.search = cls.engines[0]

    def context(self, *assumptions):
        self.ada.notebook(printing=False, mode='console')
        theory = self.ada.argument(name='Example', theme='theory', dialect='original')
        for item in assumptions:
            theory.assume(item)
        return self.ada.argument(theory, theme='fitch', dialect='original')

    def test_mixed_evidence_is_pruned_and_nearby_inputs_stay_aligned(self):
        arg = self.context('a', 'K[]', 'P[]', 'Q[]', 'P[a]', 'K[P[]]',
                           '[F[]][F[a]][K[F[]]]:[Q[a]]', '[x][P[x]]:[Q[x]]')
        goal = self.ada.exp('[Q[a]]')
        source = arg._available()
        bad, good = source[-2:]
        with self.editor._uniform_scope(True):
            scope = self.search._AnonymousScope(arg, goal)
            self.assertEqual(scope.preferred((bad, good)), (scope.trial._available()[-1],))
            self.assertFalse(scope.preferred((bad,)))
            for engine in self.engines:
                with self.subTest(engine=engine.__name__):
                    proof = engine.propose(arg._branch(), goal, (), {}, 1,
                                           similar=False, pattern=None, max_depth=8,
                                           max_attempts=1024, nearby=(bad, good))
                    self.assertTrue(proof)
                    self.assertTrue(self.editor._reuse_proof(arg._branch(), goal, proof))
        self.assertEqual(arg._available(), source)
        self.assertEqual(len(self.search._AnonymousScope(arg, goal).preferred((bad, good))), 2)

    def test_nonuniform_goals_have_no_automatic_proposal(self):
        arg = self.context('a', 'K[]', 'Q[]', '[F[]][F[a]][K[F[]]]:[Q[a]]')
        goal = self.ada._state(arg._available()[-1])
        with self.editor._uniform_scope(True):
            for engine in self.engines:
                with self.subTest(engine=engine.__name__):
                    self.assertFalse(engine.propose(arg._branch(), goal, (), {}, 1,
                                                    similar=False, pattern=None, max_depth=8,
                                                    max_attempts=1024))

    def test_named_conversion_is_retained_and_replays_without_the_policy(self):
        arg = self.context('V[]', 'a', 'd', '[V[d]]:[V[d]]', '[F[]][F[d]]:[F[a]]')
        goal = self.ada.exp('[[V[a]]:[V[d]]]')
        raw = [['apply', str(arg._available()[-1]), ['[V[]]:[V[d]]'], []]]
        self.assertEqual(self.search._checked_plan(arg, goal, raw), raw)
        with self.editor._uniform_scope(True):
            plan = self.search._checked_plan(arg, goal, raw)
            value = plan[0][2][0]
            self.assertIsInstance(value, dict)
            param, = value['parameters']
            self.assertEqual(value['body'], f'[V[{param}]]:[V[d]]')
        self.assertTrue(self.editor._reuse_proof(arg, goal, plan))

    def test_multiple_holes_get_distinct_fresh_parameters_in_the_original_order(self):
        fixed = {'R[][]', 'u0', 'u1', 'a', 'b'}
        inp = self.ada.exp('[R[][]]:[R[u0][u1]]')
        named = self.search.uniform_input(inp, fixed)
        self.assertTrue(set(named.parameters).isdisjoint(fixed))
        left, right = named.parameters
        self.assertNotEqual(left, right)
        self.assertEqual(named.body, f'[R[{left}][{right}]]:[R[u0][u1]]')
        law = self.ada.exp('[F[][]]:[F[a][b]]')
        results = [self.ada._instantiate_inference(law, [arg], fixed, set(fixed))
                   for arg in (inp, named)]
        self.assertEqual(*results)


if __name__ == '__main__':
    main()
