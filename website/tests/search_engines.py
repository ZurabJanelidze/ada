"""Independent policy and editor tests. No manuscript required."""
import importlib
import sys
from contextlib import ExitStack
from time import monotonic
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime, source


class Engines(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf8')
        for name, tag in [('ada_search', 'search-source'), ('ada_anna', 'anna-source')]:
            assert source(html, tag) == (ROOT / f'src/search/{name}.py').read_text(encoding='utf8')
        cls.editor = stack.enter_context(runtime(html))
        cls.ada = cls.editor.ada
        cls.leo = importlib.import_module('ada_search')
        cls.anna = importlib.import_module('ada_anna')

    def problem(self, names, decoy=False, noise=0):
        a, p, q, r, s, x = names
        self.ada.notebook(printing=False, mode='console')
        arg = self.ada.argument(name='Label' + a, theme='theory', dialect='original')
        for t in [a, p+'[]', q+'[]', r+'[]', s+'[]']:
            arg.assume(t)
        for i in range(noise):
            arg.assume('Other' + str(i) + '[]')
            arg.assume(f'[{x}][{p}[{x}]]:[Other{i}[{x}]]')
        arg.assume(f'[{x}][{p}[{x}]]:[{q}[{x}]]')
        arg.assume(f'[{x}][{q}[{x}]]:[{r}[{x}]]')
        goal = self.ada.exp(f'[[{x}][{s if decoy else p}[{x}]]:[{r}[{x}]]]')
        return self.ada.argument(arg, theme='fitch', dialect='original'), goal

    def propose(self, branch, goal, seconds=3):
        row = {'label': 'Unavailable to the anonymous scheduler'}
        answer = self.anna.propose(branch, goal, (), row, seconds,
                                   similar=False, pattern=None, max_depth=16, max_attempts=4096)
        if answer:
            self.assertTrue(self.editor._reuse_proof(branch._branch(), goal, answer))
        return answer

    def test_live_samples_do_not_change_the_recipe(self):
        def broken_display(text):
            raise RuntimeError("Viewer disconnected")

        for engine in (self.anna, self.leo):
            seen = []
            recipes = []
            for callback in (None, seen.append, broken_display):
                branch, goal = self.problem(('a', 'P', 'Q', 'R', 'S', 'x'))
                self.leo.set_search_observer(callback)
                try:
                    plan = engine.propose(branch, goal, (), {}, 3, similar=False,
                                          pattern=None, max_depth=16, max_attempts=4096)
                finally:
                    self.leo.set_search_observer(None)
                self.assertTrue(plan)
                self.assertTrue(self.editor._reuse_proof(branch._branch(), goal, plan))
                recipes.append(plan)
            self.assertEqual(seen[0], str(goal))
            self.assertEqual(recipes[0], recipes[1])
            self.assertEqual(recipes[0], recipes[2])

    def test_samples_are_throttled_and_use_original_names(self):
        trial, goal = self.problem(('a', 'P', 'Q', 'R', 'S', 'x'))
        seen = []
        self.leo.set_search_observer(seen.append)
        try:
            with patch.object(self.leo, 'monotonic', return_value=1) as clock:
                scope = self.leo._AnonymousScope(trial, goal)
                rule = next(r for r in scope.trial._available() if ':' in str(r))
                for _ in range(100):
                    self.leo._sample(rule)
                self.assertEqual(seen, [str(goal)])
                clock.return_value += .2
                before = scope.reverse.copy()
                self.leo._sample(rule)
                self.assertEqual(scope.reverse, before)
                self.assertIn(seen[1], [str(r) for r in trial._available()])
        finally:
            self.leo.set_search_observer(None)

    def test_long_samples_keep_every_component_and_use_public_names(self):
        trial, goal = self.problem(('a', 'Premise', 'Middle', 'Conclusion', 'Other', 'x'))
        request = self.ada.exp(str(goal) * 160)
        seen = []
        self.leo.set_search_observer(seen.append)
        try:
            with patch.object(self.leo, 'monotonic', return_value=1) as clock:
                scope = self.leo._AnonymousScope(trial, request)
                self.assertEqual(seen, [str(request)])
                self.assertGreater(len(scope.request), 2048)
                before = scope.reverse.copy()
                # A later internal goal shares the same long prefix. The
                # public spelling must include the final component too.
                another = str(scope.request) * 2
                clock.return_value += .2
                self.leo._sample(another)
                clock.return_value += .2
                self.leo._sample(another)
                self.assertEqual(seen, [str(request), str(request) * 2])
                self.assertEqual(scope.reverse, before)
                self.assertFalse(scope.created)
        finally:
            self.leo.set_search_observer(None)

    def test_focus_renaming_and_rule_retrieval(self):
        snapshots = []
        for names in [('a', 'P', 'Q', 'R', 'S', 'x'),
                      ('OtherValue', 'S', 'Stage', 'Finish', 'P', 'variable')]:
            trial, goal = self.problem(names, noise=40)
            scope = self.leo._AnonymousScope(trial, goal)
            before = tuple(scope.trial._available())
            view = self.anna._shortlist(scope.trial, scope.request, monotonic()+2)
            self.assertLess(len(view.statements), len(before))
            self.assertEqual(before, tuple(scope.trial._available()))
            snapshots.append(view.statements)
            with patch.object(self.leo, '_search_anonymous', side_effect=AssertionError('no focus success')):
                self.assertTrue(self.propose(trial, goal))
        self.assertEqual(snapshots[0], snapshots[1])


    def test_local_joins_replay_under_renaming_and_require_both_inputs(self):
        # The outer application produces a rule. Its predicate is a
        # partial application. Neither input of the inner rule is optional.
        for names in [('Gate', 'Edge', 'Blue', 'Output', 'a', 'x'),
                      ('Hold', 'Scene', 'Longer', 'Ink', 'stone', 'var')]:
            gate, edge, color, output, fixed, x = names
            for omitted in (None, 0, 1, 2):
                with self.subTest(gate=gate, omit=omitted):
                    self.ada.notebook(printing=False, mode='console')
                    theory = self.ada.argument(name='Free', theme='theory', dialect='original')
                    for token in (gate+'[]', edge+'[][]', color+'[]', output+'[]', fixed):
                        theory.assume(token)
                    theory.assume(f'[F[]][{gate}[F[]]]:[[u][{color}[u]][F[u]]:[{output}[u]]]')
                    premises = [f'{gate}[{edge}[{fixed}][]]', f'{color}[{x}]', f'{edge}[{fixed}][{x}]']
                    body = ''.join('['+p+']' for i, p in enumerate(premises) if i != omitted)
                    goal = self.ada.exp(f'[[{x}]{body}:[{output}[{x}]]]')
                    arg = self.ada.argument(theory, theme='fitch', dialect='original')
                    masked = self.leo._AnonymousScope(arg, goal)
                    row = {}
                    recipe = self.anna._local_joins(masked.trial, masked.request, row,
                                                    monotonic()+2, None, 4096)
                    self.assertFalse(arg._steps)
                    if omitted is not None:
                        self.assertIsNone(recipe)
                        self.assertNotIn('economy', row)
                        continue
                    self.assertTrue(recipe)
                    self.assertEqual(row['economy']['strategy'], 'Joining premises in local scopes')
                    self.assertTrue(self.editor._reuse_proof(arg._branch(), goal, masked.translate(recipe)))

    def test_grouping_a_rule_does_not_consume_a_vocabulary_slot(self):
        # The two laws introduce two auxiliary operators on a quantified
        # argument. Specialising the laws gives opposite conclusions.
        for names in [('A', 'D', 'U', 'V'), ('Blue', 'Ready', 'Pair', 'Wrap')]:
            pred, gate, outer, inner = names
            for omitted in (None, 0, 1):
                with self.subTest(names=names, omitted=omitted):
                    self.ada.notebook(printing=False, mode='console')
                    theory = self.ada.argument(name='Free', theme='theory', dialect='original')
                    for token in names:
                        theory.assume(token + '[]')
                    term = f'{outer}[{inner}[[[z]:[F[z]]]]]'
                    guard = f'[F[]][{gate}[F[]]]'
                    bottom = '[[B[]][y]:[B[y]]]'
                    laws = (f'{guard}:[{pred}[{term}]]', f'{guard}:[[F[{term}]]:{bottom}]')
                    for i, law in enumerate(laws):
                        if i != omitted:
                            theory.assume(law)
                    goal = self.ada.exp(f'[[{gate}[{pred}[]]]:{bottom}]')
                    arg = self.ada.argument(theory, theme='fitch', dialect='original')
                    scope = self.leo._AnonymousScope(arg, goal)
                    plan = self.anna._local_joins(scope.trial, scope.request, {},
                                                  monotonic()+2, None, 4096)
                    if omitted is None:
                        self.assertTrue(plan)
                        self.assertTrue(self.editor._reuse_proof(arg._branch(), goal, scope.translate(plan)))
                    else:
                        self.assertIsNone(plan)

    def grouped_problem(self, symbols, laws, request):
        self.ada.notebook(printing=False, mode='console')
        theory = self.ada.argument(name='Example', theme='theory', dialect='original')
        for token in symbols.split():
            theory.assume(token)
        for law in laws:
            theory.assume(self.ada.exp(law))
        arg = self.ada.argument(theory, theme='fitch', dialect='original')
        goal = self.ada.exp(request)
        return arg, goal, self.leo._AnonymousScope(arg, goal)

    def test_free_names_and_grouping_heads_are_distinct(self):
        leo = self.leo
        # A grouped rule binds z. A two-part group contains a real infix
        # formulator whose spaces distinguish it from an inference.
        term = leo._net_read('W[[[z]:[R[x][z]]]][[P[x]][[a] : [b]]]', frozenset())
        names = {'W[][]', 'R[][]', 'x', 'P[]', '[] : []', 'a', 'b'}
        self.assertEqual(leo._net_names(term), names)
        self.assertEqual(leo._net_heads(term), names | {'[]', '[][]'})
        rule = term[1][1]
        self.assertEqual(leo._net_names(rule[4][0]), {'R[][]', 'x', rule[1][0]})

    def test_leo_keeps_grouped_terms_within_the_symbol_budget(self):
        # T is new. Q already occurs in the goal. An additional operator
        # outside the group must still use another vocabulary slot.
        for extra in (False, True):
            term = 'T[[[z]:[Q[x][z]]]]'
            if extra:
                term = f'U[{term}]'
            for planner, law in (
                (self.leo._PartnerTerms, f'[x][H[x]]:[R[K[M[x]]][{term}]]'),
                (self.leo._Scatter, f'[x]:[[P[]][P[K[M[x]]]]:[P[{term}]]]'),
            ):
                with self.subTest(planner=planner.__name__, extra=extra):
                    _, _, scope = self.grouped_problem('G[][] K[] M[] a Q[][] T[] U[] H[] R[][]',
                                                       [law], '[G[K[M[a]]][Q[a][a]]]')
                    worker = planner(scope.trial, scope.request, monotonic()+2)
                    if planner is self.leo._Scatter:
                        terms = worker.domain({}, worker.goals, ())
                    else:
                        terms = worker.supported({}, worker.goals)
                    target = scope.mask(self.ada.exp(term.replace('[x]', '[a]')))
                    self.assertEqual(self.leo._net_read(target, worker.pins) in terms, not extra)

    def test_leo_preserves_exact_grouping_when_matching(self):
        for result in ('B[[P[a]]]', 'B[P[a]]'):
            arg, goal, scope = self.grouped_problem('A[] B[] P[] a',
                ['[x][A[x]]:[B[[P[x]]]]', 'A[a]'], f'[{result}]')
            worker = self.leo._Staged(scope.trial, scope.request, monotonic()+2)
            known = worker.initial.copy()
            worker.close(known, worker.goals)
            if result == 'B[P[a]]':
                self.assertNotIn(worker.goals[0], known)
                continue
            path = known[worker.goals[0]] + (('restate', str(scope.request)),)
            recipe = scope.translate(list(self.leo._net_recipe(path)))
            self.assertTrue(self.editor._reuse_proof(arg, goal, recipe))

    def test_scoped_chaining_reads_symbols_inside_a_nested_implication(self):
        term = '[[A[a]]:[B[a]]]'
        law = f'[x][P[x]][D[{term}]]:[Q[{term}][x]]'
        for facts in ([], [f'D[{term}]']):
            arg, goal, scope = self.grouped_problem('a A[] B[] D[] P[] Q[][]',
                facts + [law], f'[[t][P[t]]:[Q[{term}][t]]]')
            offers = self.leo._branch_proposals(scope.trial, scope.request, monotonic()+2)
            self.assertEqual(bool(offers), bool(facts))
            if offers:
                self.assertTrue(self.editor._reuse_proof(arg, goal, scope.translate(offers[0][1])))

    def test_anna_retrieves_by_shared_names_and_ignores_shared_grouping(self):
        arg, goal, scope = self.grouped_problem('A[] P[] Q[] R[]',
            ['[F[]][Q[F[]]]:[P[[[x]:[F[x]]]]]', '[F[]][P[[[x]:[F[x]]]]]:[R[F[]]]'],
            '[[Q[A[]]]:[R[A[]]]]')
        plan = self.anna._local_joins(scope.trial, scope.request, {}, monotonic()+2, None, 4096)
        self.assertTrue(plan)
        self.assertTrue(self.editor._reuse_proof(arg, goal, scope.translate(plan)))

        _, _, scope = self.grouped_problem('A[] P[] Q[]',
            ['[F[]][P[[[x]:[F[x]]]]]:[P[F[]]]'], '[Q[[[x]:[A[x]]]]]')
        worker = self.anna._Demand(scope.trial, scope.request, monotonic()+2)
        worker.index()
        self.assertFalse(worker.laws)

    def test_deferred_rule_expansion_leaves_room_for_local_facts(self):
        # The same premise can produce more rules than fit in the table.
        ops = [f'F{i}' for i in range(75)]
        symbols = 'A[] B[] C[] ' + ' '.join(op + '[]' for op in ops)
        laws = [f'[x][A[x]]:[[y][A[y]]:[A[{op}[y]]]]' for op in ops]
        laws.extend(('[x][A[x]]:[B[x]]', '[x][B[x]]:[C[x]]'))
        arg, goal, scope = self.grouped_problem(symbols, laws, '[[x][A[x]]:[C[x]]]')
        worker = self.anna._Demand(scope.trial, scope.request, monotonic()+2)
        with patch.object(worker, 'search', wraps=worker.search) as attempts:
            steps = worker.run()
        self.assertTrue(worker.deferred)
        self.assertEqual(attempts.call_count, 1)
        self.assertTrue(steps)
        recipe = scope.translate(worker.finish(scope.request, steps))
        self.assertTrue(self.editor._reuse_proof(arg, goal, recipe))

    def test_local_refutation_uses_available_equality_before_widening(self):
        for op, gate, goal in [('R', 'Admit', 'Test'), ('Left', 'Gate', 'Want')]:
            symbols = f'A[] {gate}[] {goal}[] {op}[] S[]'
            law = f'[U[]][x][{gate}[U[]]][A[x]]:[[[H[]][H[x]]:[H[U[x]]]]:[[G[]][y]:[G[y]]]]'
            for case in ('complete', 'missing guard', 'different operator', 'missing equality'):
                with self.subTest(op=op, case=case):
                    guard = '' if case == 'missing guard' else '[A[z]]'
                    other = 'S' if case == 'different operator' else op
                    eq = '' if case == 'missing equality' else f'[[B[]][B[z]]:[B[{other}[z]]]]'
                    request = f'[[z][{gate}[{op}[]]]{guard}{eq}:[{goal}[z]]]'
                    arg, target, scope = self.grouped_problem(symbols, [law], request)
                    worker = self.anna._Demand(scope.trial, scope.request, monotonic()+2)
                    with patch.object(worker, 'search', wraps=worker.search) as attempts:
                        steps = worker.run()
                    self.assertEqual(bool(steps), case == 'complete')
                    if steps:
                        self.assertEqual(attempts.call_count, 1)
                        recipe = scope.translate(worker.finish(scope.request, steps))
                        self.assertTrue(self.editor._reuse_proof(arg, target, recipe))

    def test_widening_recovers_a_needed_rule_and_checks_each_premise(self):
        law = '[x][A[x]]:[[B[x]]:[[C[x]]:[D[x]]]]'
        for given in ('[C[t]]', ''):
            arg, goal, scope = self.grouped_problem('A[] B[] C[] D[]', [law],
                f'[[t][A[t]][B[t]]{given}:[D[t]]]')
            worker = self.anna._Demand(scope.trial, scope.request, monotonic()+2)
            with patch.object(worker, 'search', wraps=worker.search) as attempts:
                steps = worker.run()
            self.assertEqual(attempts.call_count, 2)
            self.assertEqual(bool(steps), bool(given))
            if steps:
                recipe = scope.translate(worker.finish(scope.request, steps))
                self.assertTrue(self.editor._reuse_proof(arg, goal, recipe))

    def test_quantified_conclusion_matches_both_slot_orders_and_requires_evidence(self):
        for fixed, start, end, rel, reverse in (
            ('a', 'Start', 'End', 'Edge', False),
            ('s', 'Blue', 'Yellow', 'Pair', True),
        ):
            def term(y):
                return f'{rel}[{y}][{fixed}]' if reverse else f'{rel}[{fixed}][{y}]'

            symbols = f'{fixed} Check[] Gate[] {start}[] {end}[] {rel}[][]'
            law = (f'[F[]][Gate[{fixed}]][Check[F[]]][[u][{start}[u]]:[F[u]]]'
                   f':[[y][{end}[y]]:[F[y]]]')
            for case in ('complete', 'missing rule', 'wrong input', 'missing premise'):
                with self.subTest(rel=rel, case=case):
                    laws = [law]
                    if case != 'missing rule':
                        output = f'{rel}[v][v]' if case == 'wrong input' else term('v')
                        laws.append(f'[v][{start}[v]]:[{output}]')
                    given = f'[Check[{term("")}]]'
                    if case != 'missing premise':
                        given += f'[Gate[{fixed}]]'
                    request = f'[{given}:[[z][{end}[z]]:[{term("z")}]]]'
                    arg, goal, scope = self.grouped_problem(symbols, laws, request)
                    plan = self.anna._local_joins(scope.trial, scope.request, {},
                                                  monotonic()+2, None, 4096)
                    self.assertEqual(bool(plan), case == 'complete')
                    if plan:
                        self.assertTrue(self.editor._reuse_proof(arg, goal, scope.translate(plan)))

    def test_whole_implication_rewrite_requires_equality_and_premises(self):
        for fun, rel, reverse in [('F', 'R', False), ('Wrap', 'Joins', True)]:
            def term(x, y):
                return f'{rel}[{y}][{x}]' if reverse else f'{rel}[{x}][{y}]'

            symbols = f'A[] B[] c P[] Q[] S[] {fun}[] {rel}[][]'
            item = term('x', fun+'[U[]]')
            rule = f'[U[]][x][:[P[U[]]][S[U[]]]][Q[x]]:[[{item}]:[S[x]]]'
            for case in ('complete', 'no equality', 'wrong input', 'no group', 'no guard'):
                with self.subTest(rel=rel, case=case):
                    laws = []
                    if case != 'no equality':
                        val = 'B[]' if case == 'wrong input' else 'A[]'
                        laws.append(f'[H[]][H[c]]:[H[{fun}[{val}]]]')
                    if case != 'no group':
                        laws.append(':[P[A[]]][S[A[]]]')
                    given = '' if case == 'no guard' else '[Q[x]]'
                    request = f'[[x]{given}:[[{term("x", "c")}]:[S[x]]]]'
                    arg, goal, scope = self.grouped_problem(symbols, laws+[rule], request)
                    plan = self.anna._local_joins(scope.trial, scope.request, {},
                                                  monotonic()+2, None, 4096)
                    self.assertEqual(bool(plan), case == 'complete')
                    if plan:
                        self.assertTrue(self.editor._reuse_proof(arg, goal, scope.translate(plan)))

    def test_supplied_rewrite_precedes_recursive_rewrite(self):
        # The first equality leads to a new obligation. The second leads
        # directly to a rule already available in the outer scope.
        laws = ['[H[]][H[c]]:[H[a]]', '[H[]][H[c]]:[H[b]]', '[P[b]]:[Q[b]]']
        arg, goal, scope = self.grouped_problem('c a b P[] Q[]', laws, '[[P[c]]:[Q[c]]]')
        worker = self.anna._Demand(scope.trial, scope.request, monotonic()+2)
        with patch.object(worker, 'solve', wraps=worker.solve) as recurse:
            steps = worker.run()
        recurse.assert_not_called()
        self.assertTrue(steps)
        plan = scope.translate(worker.finish(scope.request, steps))
        self.assertTrue(self.editor._reuse_proof(arg, goal, plan))

    def test_local_join_timeout_leaves_full_search_reserve(self):
        trial, goal = self.problem(('a','P','Q','R','S','x'))
        allowance = []
        def expire(trial, request, row, end, record, attempts):
            allowance.append(end - monotonic())
            raise self.ada._SearchLimit
        with patch.object(self.anna, '_local_joins', side_effect=expire), \
             patch.object(self.anna, '_focused', return_value=None), \
             patch.object(self.leo, '_search_anonymous', return_value=None) as fallback:
            self.assertIsNone(self.propose(trial, goal))
        self.assertEqual(len(allowance), 1)
        self.assertTrue(0 < allowance[0] <= 1.2)
        self.assertGreater(fallback.call_args.args[4], 1.6)
        self.assertFalse(trial._steps)

    def test_rule_deduplication_keeps_shared_pins_and_argument_positions(self):
        for a,p,q,x,y,z in [('a','P','Q','t','u','v'), ('u','Q','P','b','x','c')]:
            self.ada.notebook(printing=False, mode='console')
            arg = self.ada.argument(name='Example', theme='theory', dialect='original')
            for token in [a,p+'[][]',q+'[]']:
                arg.assume(token)
            def rule(var, left, right):
                return self.ada.exp(f'[{var}][{p}[{left}][{right}]]:[{q}[{var}]]')
            first, renamed = rule(x,x,a),rule(y,y,a)
            reversed_inputs, repeated = rule(z,a,z),rule(z,z,z)
            for r in (first,renamed,reversed_inputs,repeated):
                arg.assume(r)
            trial=self.ada.argument(arg, theme='fitch', dialect='original')
            request=self.ada.exp(f'[[{x}][{p}[{x}][{a}]]:[{q}[{x}]]]')
            scope=self.leo._AnonymousScope(trial,request)
            source=list(scope.trial._available())
            reduced=list(self.anna._distinct(source,scope.trial._fixed_tokens,monotonic()+2))
            self.assertEqual(len(reduced), len(source)-1)
            self.assertEqual(reduced[-3:], [source[-4],source[-2],source[-1]])
            self.assertEqual(list(scope.trial._available()),source)

    def test_preview_retains_fallback_and_budget(self):
        trial,goal=self.problem(('a','P','Q','R','S','x'),noise=60)
        trial.assume('[x][R[x]]:[P[x]]')
        for i in range(75):
            trial.assume('K'+str(i)+'[]')
            trial.assume(f'[x][K{i}[x]]:[K{i}[x]]')
        calls=[]
        def reject(branch, request, hints, report, budget, **kwargs):
            calls.append((len(branch._available()),budget))
            return None
        with patch.object(self.anna,'_focused',return_value=None), \
             patch.object(self.leo,'_search_anonymous',side_effect=reject):
            self.assertIsNone(self.propose(trial,goal))
        self.assertEqual(len(calls),2)
        self.assertLess(calls[0][0],calls[1][0])
        self.assertLess(calls[0][1],1.21)
        self.assertEqual(calls[1][0],len(trial._available()))
        self.assertTrue(0<calls[1][1]<3)

    def test_renamed_duplicate_rules_do_not_fill_shortlist(self):
        trial,goal=self.problem(('a','P','Q','R','S','x'))
        for i in range(20):
            trial.assume(f'[u{i}][S[u{i}]]:[R[u{i}]]')
        scope=self.leo._AnonymousScope(trial,goal)
        view=self.anna._shortlist(scope.trial,scope.request,monotonic()+2)
        self.assertEqual(sum(map(self.ada.isInf,view.statements)),3)
        with patch.object(self.leo,'_search_anonymous',side_effect=AssertionError('missed early proof')):
            self.assertTrue(self.propose(trial,goal))


    def test_witness_join_uses_the_correct_matcher(self):
        # Predicate arguments can require more than one fresh output.
        # The closure planner also has its own, incompatible instances method.
        for facts, expected in [(('Link[a][b]', 'Ready[b]'),True),
                                (('Link[a][b]', 'Ready[a]'),False)]:
            self.ada.notebook(printing=False,mode='console')
            theory=self.ada.argument(name='Example',theme='theory',dialect='original')
            for value in ('a','b','Link[][]','Ready[]',*facts):
                theory.assume(value)
            trial=self.ada.argument(theory,theme='fitch',dialect='original')
            goal=self.ada.exp('[:[x][y][Link[x][y]][Ready[y]]]')
            scope=self.leo._AnonymousScope(trial,goal)
            solver=self.leo._TraceClosure(scope.trial,scope.request,monotonic()+2)
            path=solver.direct(solver.initial,solver.goals[0])
            self.assertEqual(bool(path),expected)
            if path:
                recipe=scope.translate(list(self.leo._net_recipe(path + (("restate", str(scope.request)),))))
                self.assertTrue(self.editor._reuse_proof(trial._branch(),goal,recipe))


    def test_rule_selection_follows_definitions_without_extra_evidence(self):
        from types import SimpleNamespace
        for x, p, q, r, unused in (('x','P','Q','R','S'), ('w','M','U','F','C')):
            exp=self.ada.exp
            ps,qs,rs,noise=(exp(k+'[]') for k in (p,q,r,unused))
            view=SimpleNamespace(
                _fixed_tokens=frozenset((ps,qs,rs,noise)),
                _definitions=(
                    SimpleNamespace(token=qs,body=exp(f'{r}[{x}]')),
                    SimpleNamespace(token=ps,body=exp(f'{q}[{x}]')),
                    SimpleNamespace(token=rs,body=exp(f'{p}[{x}]')),
                    SimpleNamespace(token=noise,body=exp(f'{p}[{x}]'))))
            active=self.anna._vocabulary(view,{ps},monotonic()+1)
            self.assertEqual(active,{ps,qs,rs})
            self.assertNotIn(noise,active)
            self.assertEqual(view._fixed_tokens,frozenset((ps,qs,rs,noise)))


    def test_missing_premise(self):
        trial, goal = self.problem(('a', 'P', 'Q', 'R', 'S', 'x'), decoy=True)
        self.assertIsNone(self.propose(trial, goal, 0.25))

    def test_schematic_goal_with_earlier_rules(self):
        # The goal has no fixed symbols to use as retrieval keys. No
        # manuscript or previously written derivation is available.
        for x, y, test in [('u', 'v', 'F'), ('left', 'right', 'Probe')]:
            with self.subTest(test=test):
                self.ada.notebook(printing=False, mode='console')
                cache = self.editor.DocumentCache()
                cache.search_engine = 'anna'
                lines = ['Theory Example',
                         'Axiom For any a, b, X(), if a = b then (X(a) iff X(b))',
                         'Axiom For any a, b, c, if a = b, b = c then a = c',
                         f'Theorem For any {x}, {y}, we have (({x} = {y}) iff '
                         f'(for any {test}(), we have ({test}({x}) ⇔ {test}({y}))))',
                         'Prove @4']
                with patch.object(self.leo, '_search_anonymous', side_effect=AssertionError('missed quick proof')):
                    rows = self.editor.run_document(lines, ['1','2','3','4','5'],
                                                    seconds=3, cache=cache)['rows']
                self.assertTrue(all(r['status'] == 'ok' for r in rows))
                score = rows[-1]['economy']
                self.assertEqual((score['engine'], score['route'], score['selected_count']),
                                 ('anna', 'reuse', 3))

    def test_nested_rule_projection_requires_its_own_premise(self):
        # After specialising a universal hypothesis, the requested rule
        # may occur at either position, and may itself have several outputs.
        for reverse in (False, True):
            for premise in ('Ready', 'Extra'):
                with self.subTest(reverse=reverse, premise=premise):
                    self.ada.notebook(printing=False, mode='console')
                    arg = self.ada.argument(name='Example', theme='theory', dialect='original')
                    for symbol in ('Ready[]', 'Other[]', 'Done[]', 'Extra[]', 'a'):
                        arg.assume(symbol)
                    rules = ['[[Other[x]]:[Done[x]]]', '[[Ready[x]]:[Extra[x]][Done[x]]]']
                    law = self.ada.exp('[x]:' + ''.join(reversed(rules) if reverse else rules))
                    arg.assume(law)
                    arg.assume(premise + '[a]')
                    branch = self.ada.argument(arg, theme='fitch', dialect='original')
                    solver = self.leo._WithTheorems(branch, 512, monotonic()+2)
                    found = solver._specialise_local(branch, self.ada.exp('Done[a]'), (law,))
                    self.assertEqual(found, premise == 'Ready')
                    if found:
                        goal = self.ada.exp('[Done[a]]')
                        # Select the requested fact from the complete application.
                        branch._restate((goal,), '')
                        proof = self.editor._proof_recipe(branch, 0)
                        fresh = self.ada.argument(arg, theme='fitch', dialect='original')
                        self.assertTrue(self.editor._reuse_proof(fresh, goal, proof))
                    else:
                        self.assertFalse(branch._steps)

    def test_fallback_receives_full_context_and_remaining_clock(self):
        trial, goal = self.problem(('a', 'P', 'Q', 'R', 'S', 'x'), noise=4)
        with patch.object(self.anna, '_focused', return_value=None), \
             patch.object(self.leo, '_search_anonymous', wraps=self.leo._search_anonymous) as fallback:
            self.assertTrue(self.propose(trial, goal))
        args = fallback.call_args.args
        self.assertEqual(len(args[0]._available()), len(trial._available()))
        self.assertEqual(args[2], ())
        self.assertGreater(args[4], 0)
        self.assertLess(args[4], 3)

    def test_switch_after_miss_and_replay(self):
        e = self.editor
        self.ada.notebook(printing=False, mode='console')
        cache = e.DocumentCache()
        lines = ['Theory Test', 'Formulators P(), Q(), a', 'Axiom P(a)',
                 'Axiom For any x, if P(x) then Q(x)', 'Theorem Q(a)', 'Prove @5']
        def check():
            result = e.run_document(lines, list(map(str, range(1,7))), seconds=3, cache=cache)
            return result['rows'][-1]
        cache.batch_partial = True
        with patch.object(self.leo, 'propose', return_value=None) as rejected:
            self.assertEqual(check()['status'], 'miss')
            rejected.assert_called_once()
        cache.search_engine = 'anna'
        with patch.object(self.anna, 'propose', wraps=self.anna.propose) as selected:
            row = check()
            self.assertEqual(row['status'], 'ok', row.get('message'))
            self.assertEqual(row['economy']['engine'], 'anna')
            selected.assert_called_once()
        cache.search_engine = 'leo'
        with patch.object(self.leo, 'propose', side_effect=AssertionError('repeated confirmed proof')):
            self.assertEqual(check()['economy']['engine'], 'anna')

    def test_single_command_and_false_proposal(self):
        # No batch, no imports and no proof history. A direct command has
        # to use the selected engine and replay its result independently.
        lines = ['Theory X', 'Formulators P(), Q(), a', 'Axiom P(a)',
                 'Axiom For any x, if P(x) then Q(x)', 'Prove Q(a)']

        def run(engine, commands):
            self.ada.notebook(printing=False, mode='console')
            cache = self.editor.DocumentCache()
            cache.search_engine = engine
            numbers = [str(i + 1) for i in range(len(commands))]
            return self.editor.run_document(commands, numbers, seconds=3, cache=cache)['rows'][-1]

        for selection, version in [('leo', None), ('anna', 4), ('cole', 1), ('lisa', 1), ('jake', 1), ('iris', 2), ('unsupported', None)]:
            row = run(selection, lines)
            self.assertEqual(row['status'], 'ok', row.get('message'))
            self.assertEqual(row['economy']['engine'], selection if version else 'leo')
            self.assertEqual(row['economy'].get('engineVersion'), version)
        with patch.object(self.anna, 'propose', side_effect=lambda trial, goal, *a, **k:
                          [['restate', str(goal)]]) as propose:
            row = run('anna', lines[:3] + lines[-1:])
            self.assertTrue(propose.called)
            self.assertNotEqual(row['status'], 'ok')

    def test_tess_uses_v60_and_bypasses_milo_for_single_rule(self):
        html = (ROOT / 'public/editor/index.html').read_text()
        self.assertEqual(source(html, 'tess-source'), (ROOT / 'src/search/ada_tess.py').read_text())
        lines = ['Theory X', 'Formulators P(), Q(), a', 'Axiom P(a)',
                 'Axiom For any x, if P(x) then Q(x)', 'Theorem Q(a)', 'Prove @5']
        for version in ('59', '60'):
            with self.subTest(version=version), runtime(html, kernel=version) as e:
                e.ada.notebook(printing=False, mode='console')
                cache = e.DocumentCache()
                cache.search_engine = 'tess'
                cache.milo_advice = lambda *_: self.fail('Tess requested a strategy ranking')
                with patch.object(importlib.import_module('ada_search'), 'propose',
                                  side_effect=AssertionError('Tess delegated to Leo')):
                    row = e.run_document(lines, list('123456'), seconds=1, cache=cache)['rows'][-1]
                if version == '59':
                    self.assertNotEqual(row['status'], 'ok')
                    self.assertIn('v60', row['message'])
                    self.assertNotIn('ada_tess', sys.modules)
                else:
                    self.assertEqual(row['status'], 'ok', row.get('message'))
                    score = row['economy']
                    self.assertEqual((score['engine'], score['engineVersion']), ('tess', 1))
                    self.assertNotIn('milo', score)

    def test_verification_does_not_import_engines(self):
        with runtime((ROOT / 'public/editor/index.html').read_text(encoding='utf8')) as e:
            e.ada.notebook(printing=False, mode='console')
            cache = e.DocumentCache()
            cache.search_engine = 'anna'
            lines = ['Theory X', 'Axiom For any x, x = x', 'Formulators a', 'Conclude by @2 with a: a = a']
            rows = e.run_document(lines, ['1', '2', '3', '4'], seconds=0, cache=cache)['rows']
            self.assertEqual(rows[-1]['status'], 'ok')
            for name in ('ada_search', 'ada_anna', 'ada_cole', 'ada_lisa', 'ada_jake', 'ada_iris', 'ada_tess', 'ada_saturation'):
                self.assertNotIn(name, sys.modules)


if __name__ == '__main__':
    main()
