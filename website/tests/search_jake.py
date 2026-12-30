"""Jake's structural retrieval, common fallback and policy boundaries."""
from contextlib import ExitStack
import importlib
from time import monotonic
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime, source


class Jake(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / 'public/editor/index.html').read_text()
        cls.editor = stack.enter_context(runtime(html))
        cls.ada = cls.editor.ada
        cls.jake = importlib.import_module('ada_jake')
        cls.versions = [(source(html, name + '-source'), ROOT / ('src/search/ada_' + name + '.py'))
                        for name in ('jake', 'saturation')]

    def context(self, *items):
        self.ada.notebook(printing=False, mode='console')
        theory = self.ada.argument(name='Example', theme='theory', dialect='original')
        for item in items:
            theory.assume(item)
        return self.ada.argument(theory, theme='fitch', dialect='original')

    def attempt(self, trial, goal, seconds=1, **kwargs):
        row = {}
        before = trial._available()
        recipe = self.jake.propose(trial, goal, (), row, seconds, similar=False,
                                   pattern=None, max_depth=16, max_attempts=10000, **kwargs)
        self.assertFalse(trial._steps)
        self.assertEqual(trial._available(), before)
        if recipe:
            self.assertEqual(row['economy']['engineVersion'], 1)
            self.assertTrue(self.editor._reuse_proof(trial._branch(), goal, recipe))
        return recipe

    def test_predicate_lifting_in_indexed_preview(self):
        for pred, step in (('Ready', 'Next'), ('Marked', 'Step')):
            for complete in (False, True):
                laws = [
                    f'[[x][c][T[]][{pred}[c][x]][[y][Seed[c][y]]:[T[y]]]'
                    f'[[z][T[z]]:[T[{step}[z]]]]:[T[x]]]',
                    f'[[u][c][{pred}[c][u]]:[{pred}[c][{step}[u]]]]',
                ]
                if complete:
                    laws.append(f'[[u][c][Seed[c][u]]:[{pred}[c][u]]]')
                trial = self.context(pred + '[][]', step + '[]', 'Seed[][]', *laws)
                goal = self.ada.exp(f'[[b][a][F[]][{pred}[b][a]][[u][Seed[b][u]]:[F[u]]]'
                                    f'[[v][{pred}[b][v]]:[F[{step}[v]]]]:[F[a]]]')
                before = trial._available()
                with self.jake.saturation.scope():
                    scope = self.jake.leo._AnonymousScope(trial, goal)
                    report = {}
                    plan = self.jake._preview(scope.trial, scope.request, report, monotonic() + 2,
                                              12, 8192, None, None)
                    self.assertEqual(bool(plan), complete)
                    if plan:
                        self.assertEqual(report['economy']['strategy'], 'Lifting predicate arguments')
                        self.assertTrue(self.editor._reuse_proof(trial._branch(), goal, scope.translate(plan)))
                self.assertEqual(before, trial._available())

    def test_linked_view_keeps_related_evidence_without_changing_scope(self):
        trial = self.context('x', 'F[]', 'P[]', 'Q[]', 'R[]', 'S[]', 'P[x]',
                             '[z][P[z]]:[Q[F[z]]]', '[z][Q[F[z]]]:[R[z]]',
                             '[z][S[z]]:[S[F[z]]]', '[z][S[z]]:[S[z]]')
        goal = self.ada.exp('[[w][P[w]]:[R[w]]]')
        original = self.jake.leo._PlanningView(trial).statements
        before = trial._available()
        view = self.jake._linked_view(trial, goal, monotonic() + 1, 1)
        self.assertEqual(view.statements, original[-5:-2])
        self.assertNotIn(original[-1], view.statements)
        self.assertEqual(tuple(x for x in original if x in view.statements), view.statements)
        self.assertEqual(before, trial._available())
        with self.assertRaises(self.ada._SearchLimit):
            self.jake._linked_view(trial, goal, monotonic() - 1, 1)

    def test_linked_view_includes_both_sides_of_a_tie(self):
        for order in (('P', 'Q'), ('Q', 'P')):
            trial = self.context('A[]', 'P[]', 'Q[]', 'U[]',
                                 *(f'[x][{name}[x]]:[A[x]]' for name in order),
                                 '[x][U[x]]:[U[x]]')
            goal = self.ada.exp('[[x]:[A[x]]]')
            original = self.jake.leo._PlanningView(trial).statements
            view = self.jake._linked_view(trial, goal, monotonic() + 1, 1)
            self.assertEqual(view.statements, original[-3:-1])

    def test_sources_match(self):
        for bundled, path in self.versions:
            self.assertEqual(bundled, path.read_text())

    def test_positions_check_only_fixed_heads(self):
        exp = self.ada.exp
        planner = self.jake._Plans(1024, monotonic() + 1)
        rule = exp('[x][P[x]]:[T[x][W[a]]]')
        fixed = frozenset(('P[]', 'T[][]', 'W[]', 'a', 'b'))
        with patch.object(self.jake.leo._LocalPlans, 'demands', return_value=iter(())) as match:
            self.assertFalse(list(planner.demands(rule, exp('T[W[a]][W[b]]'), fixed)))
            match.assert_not_called()
        self.assertTrue(list(planner.demands(rule, exp('T[W[b]][W[a]]'), fixed)))
        both = exp('[x][P[x]]:[T[x][W[a]]][T[x][W[b]]]')
        self.assertTrue(list(planner.demands(both, exp('T[a][W[b]]'), fixed)))

    def test_preview_miss_keeps_shared_catalogue_available(self):
        trial = self.context('a', 'P[]', 'Q[]', 'P[a]', '[x][P[x]]:[Q[x]]')
        goal = self.ada.exp('[Q[a]]')
        leo = self.jake.leo
        with patch.object(self.jake, '_preview', return_value=None) as preview, \
             patch.object(leo, '_search_anonymous', wraps=leo._search_anonymous) as common:
            self.assertFalse(self.attempt(trial, goal, seconds=0))
            preview.assert_not_called()
            common.assert_not_called()
            self.assertTrue(self.attempt(trial, goal))
            preview.assert_called_once()
            common.assert_called_once()

    def test_operator_inputs_respect_binders_arity_and_priority(self):
        trial = self.context('D[]', 'A[]', 'Q[][]', 'J[]')
        goal = self.ada.exp('[D[[[L[]][u][L[u]]:[W[]][W[u]][A[u]][Q[u][u]]]]]')
        closed = self.ada.exp('[D[[[L[]][u][L[u]]:[W[]][W[u]]]]]')
        self.assertTrue(self.jake._has_operator_input(trial, goal))
        self.assertFalse(self.jake._has_operator_input(trial, closed))
        demand = self.jake.anna._Demand(trial, goal, monotonic() + 1)
        fact = self.jake.leo._net_read(self.ada.components(goal)[0], demand.pins)
        # Only J is offered bare. Neither the parameter L nor the witness W
        # can become an input outside the nested inference.
        inputs = demand.operator_inputs((fact, ('D[]', 'J[]'), fact))
        self.assertEqual(inputs, {1: ['J[]', 'A[]'], 2: ['Q[][]']})

    def test_join_with_an_operator_supplied_under_a_binder(self):
        bottom = '[[B[]][y]:[B[y]]]'
        for pred, gate, op, value in (('A', 'D', 'U', 'c'), ('Blue', 'Open', 'Next', 'seed')):
            symbols = (pred + '[]', gate + '[]', op + '[]', value)
            guard = f'[F[]][:[{gate}[[[i]:[F[i]]]]][[v][{pred}[v]]:[F[v]]]]'
            term = f'{op}[{value}]'
            laws = (f'{guard}:[{pred}[{term}]]', f'{guard}:[[F[{term}]]:{bottom}]')
            goal = self.ada.exp(f'[[{gate}[[[x]:[{pred}[x]]]]]:{bottom}]')
            for omitted in (None, 0, 1):
                with self.subTest(pred=pred, omitted=omitted):
                    trial = self.context(*symbols, *(r for i, r in enumerate(laws) if i != omitted))
                    scope = self.jake.leo._AnonymousScope(trial, goal)
                    with self.jake.saturation.scope():
                        plan = self.jake.anna._local_joins(scope.trial, scope.request, {},
                                                           monotonic() + 1, None, 4096)
                    if omitted is not None:
                        self.assertIsNone(plan)
                        continue
                    self.assertTrue(plan)
                    self.assertTrue(self.editor._reuse_proof(trial._branch(), goal, scope.translate(plan)))
                    with patch.object(self.jake.leo, '_search_anonymous', return_value=None):
                        self.assertTrue(self.attempt(trial, goal))

    def test_unsaturated_shortcut_cannot_hide_a_legal_proof(self):
        items = ('a', 'T[]', 'P[]', 'Q[]', 'R[]', 'T[P[]]', '[T[P[]]]:[R[a]]')
        arg = self.context(*items)
        bad = arg._available()[-1]
        goal = self.ada.exp('[R[a]]')
        self.assertFalse(self.attempt(arg, goal, .15, nearby=(bad,)))
        arg = self.context(*items, 'Q[a]', '[Q[a]]:[R[a]]')
        plan = self.attempt(arg, goal, nearby=(bad,))
        self.assertTrue(plan)
        self.assertNotIn(str(bad), repr(plan))

    def test_cache_across_switches_and_checking_an_existing_proof(self):
        self.ada.notebook(printing=False, mode='console')
        cache = self.editor.DocumentCache()
        lines = ['Theory R', 'Formulators T(), P()', 'Axiom T(P())', 'Theorem T(P())']

        def run(end, seconds):
            doc = lines + end
            return self.editor.run_document(doc, [str(i+1) for i in range(len(doc))],
                                            cache=cache, seconds=seconds)['rows']

        for toggle in (True, False):
            cache.uniform_search = toggle
            for engine in ('leo', 'jake', 'iris', 'anna'):
                cache.search_engine = engine
                row = run(['Prove @4'], .3)[-1]
                self.assertEqual(row['status'], 'miss' if engine in ('jake', 'iris') else 'ok', row)
                if engine in ('jake', 'iris'):
                    self.assertIn(engine.title() + ' requires a saturated goal', row['message'])
        cache.search_engine = 'jake'
        self.assertTrue(all(row['status'] == 'ok' for row in
                            run(['Proof', 'Conclude as in @3', 'QED'], 0)))


if __name__ == '__main__':
    main()
