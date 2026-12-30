"""Jake's syntax policy, candidate pruning and independent recipe replay."""

from contextlib import ExitStack
import importlib
from time import monotonic
from unittest import TestCase, main

from search_separation import ROOT, runtime


class Saturation(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime((ROOT / 'public/editor/index.html').read_text()))
        cls.ada = cls.editor.ada
        cls.policy = importlib.import_module('ada_saturation')
        cls.search = importlib.import_module('ada_search')

    def context(self, *items):
        self.ada.notebook(printing=False, mode='console')
        theory = self.ada.argument(name='Example', theme='theory', dialect='original')
        for item in items:
            theory.assume(item)
        return self.ada.argument(theory, theme='fitch', dialect='original')

    def test_lifting_view_falls_back_for_auxiliary_evidence(self):
        # The sibling conclusion is absent from the question. A miss on
        # the small view must not prevent a full search using all conclusions.
        for complete in (False, True):
            theory = self.context('Good[]', 'Next[]', 'Seed[]', 'Black[]', 'Middle[]')
            theory.assume('[[x][T[]][Good[x]][[y][Seed[y]]:[T[y]]]'
                          '[[z][T[z]]:[T[Next[z]]]]:[T[x]]]')
            theory.assume('[[u][Good[u]]:[Good[Next[u]]]]')
            theory.assume('[[u][Seed[u]]:[Middle[u]]]')
            if complete:
                theory.assume('[[u][Seed[u]]:[Good[u]][Middle[u]]]')
            target = ('[[x][Good[x]][[u][Seed[u]]:[Black[u]]]'
                      '[[u][Good[u]]:[Black[Next[u]]]]:[Black[x]]]')
            trial = self.ada.argument(theory, theme='fitch', dialect='original')
            goal = self.ada.exp(target)
            with self.policy.scope():
                scope = self.search._AnonymousScope(trial, goal)
                view = self.search._PlanningView(scope.trial)
                view.statements += (view.statements[-1],) * 256
                small = self.search._lifting_view(view, scope.request, monotonic() + 2)
                self.assertIsNotNone(small)
                self.assertLess(len(small.statements), len(view.statements))
                self.assertFalse(self.search._lifting_proposals(small, scope.request, monotonic() + 2))
                results = self.search._lifting_proposals(view, scope.request, monotonic() + 2)
                self.assertEqual(bool(results), complete)
                for _, plan in results:
                    self.assertTrue(self.editor._reuse_proof(trial._branch(), goal, scope.translate(plan)))

    def test_unfolded_output_requires_its_local_guards(self):
        projection = '[[y][Ready[y]]:[[z][Ripe[z]]:[Link[y][z]]]]'
        bridge = '[[z][Seed[z]]:[Ripe[z]]]'
        rule = ('[[F[]][x][y][F[x]][[z][Seed[z]]:[Link[y][z]]]'
                ':[[W[]][W[K[x][F[x]]]]:[W[y]]]]')
        for alias, reverse in (('Alias', False), ('Wrap', True)):
            for omit in (None, projection, bridge, rule):
                with self.subTest(alias=alias, omit=omit):
                    theory = self.context('K[][]', 'Tag[]', 'Ready[]', 'Ripe[]', 'Seed[]', 'Link[][]')
                    theory.introduce(alias + '[]', ('x',), 'K[x][Tag[x]]')
                    laws = (projection, bridge, rule)
                    for item in reversed(laws) if reverse else laws:
                        if item != omit:
                            theory.assume(item)
                    target = '[[u][v][Tag[u]][Ready[v]]:[[T[]][T[' + alias + '[u]]]:[T[v]]]]'
                    self.check_saturated_plan(theory, self.search._defined_outputs_proposals,
                                              target, omit is None)

    def test_defined_assumptions_supply_each_others_inputs(self):
        # Two different packages give conditional equations with a common
        # term. Only the second package's outer condition proves itself.
        for op, reverse in (('Combine', False), ('Blend', True)):
            for omit in (None, 'guard', 'left', 'right', 'input'):
                with self.subTest(op=op, omit=omit):
                    theory = self.context(op + '[][]', 'Gate[]', 'P[]', 'Q[]')
                    left = ('[Gate[a]]:[P[a]][[y][Q[y]]:[[F[]][F[' + op + '[a][y]]]:[F[a]]]]')
                    right = ('[[T[]][z][T[z]]:[T[z]]]:'
                             + ('' if omit == 'input' else '[Q[b]]')
                             + '[[x][P[x]]:[[H[]][H[' + op + '[x][b]]]:[H[b]]]]')
                    theory.introduce('Left[]', ('a',), left)
                    theory.introduce('Right[]', ('b',), right)
                    given = {'guard': '[Gate[u]]', 'left': '[Left[u]]', 'right': '[Right[v]]'}
                    hs = ''.join(given[k] for k in (reversed(given) if reverse else given) if k != omit)
                    target = '[[u][v]' + hs + ':[[B[]][B[u]]:[B[v]]]]'
                    self.check_saturated_plan(theory, self.search._defined_outputs_proposals,
                                              target, omit is None)

    def test_factoring_a_definition_keeps_every_guard(self):
        # Both flags conditionally identify their argument with a constant.
        # A schematic implication can shorten the proof only if every
        # condition for obtaining that implication is already satisfied.
        method = self.search._defined_outputs_proposals
        for bridge, count in (('none', 8), ('available', 7), ('conditional', 8)):
            with self.subTest(bridge=bridge):
                theory = self.context('Gate[]', 'C')
                theory.introduce('Flag[]', ('a',), '[Gate[a]]:[[F[]][F[C]]:[F[a]]]')
                if bridge != 'none':
                    extra = '[[P[x]]:[Q[y]]]' if bridge == 'conditional' else ''
                    theory.assume('[[P[]][Q[]][x][y][[R[]][R[P[x]]]:[R[Q[y]]]]'
                                  + extra + ':[[P[x]]:[Q[y]]]]')
                goal = '[[u][v][Flag[u]][Flag[v]][Gate[u]][Gate[v]]:[[B[]][B[u]]:[B[v]]]]'
                plan = self.check_saturated_plan(theory, method, goal, True)
                self.assertEqual(self.search.cost(plan), (count, count))
                self.check_saturated_plan(theory, method, goal.replace('[Gate[v]]', ''), False)
                # Two declarations alone do not warrant a lemma when
                # the derivation actually uses just one of the instances.
                single = goal.replace('B[u]', 'B[C]')
                plan = self.check_saturated_plan(theory, method, single, True)
                self.assertLessEqual(self.search.cost(plan)[0], 5)

    def test_two_instances_of_a_definition_in_a_fresh_document(self):
        from benchmark_uniform_search import run_case

        # No inherited theorems or closure assumption. The goal itself
        # mentions neither the product nor the operation's domain.
        lines = ('Theory Magmas', 'Formulators ()⋅() of (), () is in ()',
                 'Introduce (e) is an identity for (M) = (true implies e is in M and for all x, '
                 'if x is in M then x⋅e of M = x and e⋅x of M = x)',
                 'Theorem For any M, e, f, if e is an identity for M, f is an identity for M then e = f')
        for engine in ('leo', 'jake'):
            with self.subTest(engine=engine):
                ms, _ = run_case(self.editor, engine, lines, uniform=True, seconds=3)
                self.assertIsNotNone(ms)

    def test_new_term_after_opening_an_existential(self):
        for name in ('Next', 'Step'):
            for enabled in (True, False):
                theory = self.context('P[]', 'T[]', 'Q[][]', 'H[][]', name + '[]')
                theory.assume('[[a][P[a]]:[:[n][T[n]][Q[n][a]]]]')
                if enabled:
                    theory.assume(f'[[n][T[n]]:[T[{name}[n]]]]')
                theory.assume(f'[[n][u][v][Q[n][u]][H[u][v]]:[Q[{name}[n]][v]]]')
                theory.assume('[[n][z][T[n]][Q[n][z]]:[P[z]]]')
                self.check_saturated_plan(theory, self.search._stream_witness_proposals,
                                          '[[x][y][P[x]][H[x][y]]:[P[y]]]', enabled)

    def test_local_and_ambient_names_share_shape_but_have_different_roles(self):
        saturated = self.policy.saturated
        for expr in ('[P[]]', '[P[]][P[a]]:[Q[a]]', '[a]:[P[]][P[a]]',
                     '[[P[]][P[a]]:[Q[a]]][[P[]]:[Q[b]]]'):
            with self.subTest(expr=expr):
                self.assertTrue(saturated(expr))
                self.assertFalse(saturated(expr, {'P[]'}))
                self.assertTrue(saturated(expr, {'Q[]'}))
        self.assertTrue(saturated('[R[][]][R[x][a]]:[R[y][a]]'))
        self.assertTrue(saturated('R[x][y]', {'R[][]'}))
        for expr in ('P[]', 'T[P[]]', 'R[][y]', '[R[][]][R[x][]]:[R[y][]]',
                     '[F[]][[F[]]:[Q]]:[T]', '[]', '[]:[P[x]]', '[P[x]]:[]'):
            with self.subTest(expr=expr):
                self.assertFalse(saturated(expr))

    def test_skip_unfilled_uses_but_keep_declarations_and_other_evidence(self):
        arg = self.context('a', 'P[]', 'T[]', 'Q[]', 'R[]', 'T[P[]]', 'Q[a]',
                           '[T[P[]]]:[R[a]]', '[Q[a]]:[R[a]]')
        goal = self.ada.exp('[R[a]]')
        old = arg._available()
        bad, good = old[-2:]
        recipe = [['apply', str(bad), [], []]]
        with self.editor._uniform_scope(True):
            self.assertTrue(self.editor._reuse_proof(arg._branch(), goal, recipe))
            with self.policy.scope():
                scope = self.search._AnonymousScope(arg, goal)
                self.assertEqual(scope.omitted, {'T[P[]]', bad})
                self.assertEqual(scope.preferred((bad, good)), (scope.trial._available()[-1],))
                self.assertFalse(self.editor._reuse_proof(arg, goal, recipe))
                self.assertEqual(arg._available(), old)
                self.assertTrue(self.editor._reuse_proof(
                    arg._branch(), goal, [['apply', str(good), [], []]]))
            self.assertTrue(self.editor._reuse_proof(arg._branch(), goal, recipe))

    def test_same_open_spelling_as_formal_hole_and_as_unfilled_use(self):
        fixed = {'P[]', 'Q[]', 'R[][]', 'T[]', 'a', 'b'}
        law = self.ada.exp('[F[]][F[a]]:[Q[a]]')

        def instance(template, checked=None):
            return self.ada._instantiate_inference(law, [template], fixed, set(fixed), checked=checked)

        unfilled = self.ada.abstract(('x',), 'T[P[]]')
        self.assertEqual(instance(unfilled), '[T[P[]]]:[Q[a]]')
        with self.policy.scope():
            with self.assertRaises(self.editor._NonUniform):
                instance(unfilled)
            self.assertEqual(instance('T[P[]]'), instance(self.ada.abstract(('x',), 'T[P[x]]')))
            self.assertEqual(instance('R[][b]'), '[R[a][b]]:[Q[a]]')
            self.assertEqual(instance('P[]'), '[P[a]]:[Q[a]]')
            self.assertEqual(instance('[]:[Q[b]]'), '[[a]:[Q[b]]]:[Q[a]]')
            declared = self.ada.abstract(('x',), '[M[]][M[x]]:[Q[a]]')
            self.assertTrue(self.policy.saturated(instance(declared), fixed))
            checked = []
            self.assertEqual(instance('[P[]]:[P[b]]', checked), '[[P[a]]:[P[b]]]:[Q[a]]')
            self.assertIsInstance(checked[0], self.ada.Abstraction)
            self.assertTrue(self.policy.saturated(checked[0].body, fixed))

    def test_replay_checks_intermediate_steps_even_if_final_step_is_saturated(self):
        arg = self.context('a', 'T[]', 'P[]', 'Q[]', 'T[P[]]', 'Q[a]')
        goal = self.ada.exp('[Q[a]]')
        plan = [['restate', '[T[P[]]]'], ['restate', '[Q[a]]']]
        with self.policy.scope():
            self.assertFalse(self.editor._reuse_proof(arg, goal, plan))
            self.assertEqual(arg._steps, [])
            self.assertTrue(self.editor._reuse_proof(arg._branch(), goal, plan[1:]))
        self.assertTrue(self.editor._reuse_proof(arg, goal, plan))

    def test_predicate_witness_uses_only_proved_conditions_and_local_renamings(self):
        # The first two outputs are implications in reverse dependency order.
        # The last uses the same bound argument with another local name.
        source = ('[a][P[]]:[[D[a]]:[K[F[z][a][P[z]]]]]'
                  '[[H[a]][J[a]]:[D[a]]][[x][L[x][F[y][a][P[y]]]]:[P[x]]]')
        finish = '[s][K[s]][[x][L[x][s]]:[G[x]]]:[G[U[s]]]'
        goal = '[[a][H[a]][J[a]]:[:[b][G[b]]]]'

        def check(rule, target, expected):
            trial = self.context('H[]', 'J[]', 'D[]', 'F[][][]', 'K[]', 'L[][]',
                                 'G[]', 'U[]', 'c', rule, finish)
            with self.policy.scope():
                request = self.ada.exp(target)
                scope = self.search._AnonymousScope(trial, request)
                proposals = self.search._intermediate_proposals(
                    scope.trial, scope.request, monotonic() + 1)
                self.assertEqual(bool(proposals), expected)
                for _, recipe in proposals:
                    self.assertTrue(self.editor._reuse_proof(
                        scope.trial._branch(), scope.request, recipe))
                    self.assertTrue(self.editor._reuse_proof(
                        trial._branch(), request, scope.translate(recipe)))

        check(source, goal, True)
        check(source, goal.replace('[J[a]]', ''), False)
        check(source.replace('F[y][a][P[y]]', 'F[c][a][P[c]]'), goal, False)

    def test_local_arguments_determine_only_the_predicate(self):
        search = self.search
        fixed = frozenset(('K[][][]', 'c'))

        def read(text):
            return search._net_read(self.ada.exp(text), fixed)

        left = read('K[a][b][F[a][b]]')
        right = read('K[u][v][G[u][v]]')
        params, env = ('F[][]',), {}
        self.assertTrue(search._net_unify(left, right, params, env))
        self.assertEqual(env, {'F[][]': 'G[][]'})
        for other in ('K[u][v][G[v][u]]', 'K[u][v][G[u][u]]', 'K[u][v][H[u][v]]',
                      'K[c][v][G[c][v]]'):
            with self.subTest(other=other):
                self.assertFalse(search._net_unify(left, read(other), params, env.copy()))
        # An occurrence fixed by an enclosing inference stays rigid even
        # when there is a bare argument with the same spelling inside K.
        self.assertNotEqual(read('[x]:[K[x][v][G[x][v]]]'),
                            read('[x]:[K[u][v][G[u][v]]]'))

    def check_saturated_plan(self, theory, method, target, expected):
        trial = self.ada.argument(theory, theme='fitch', dialect='original')
        goal = self.ada.exp(target)
        with self.policy.scope():
            scope = self.search._AnonymousScope(trial, goal)
            plans = method(scope.trial, scope.request, monotonic() + 2)
            self.assertEqual(bool(plans), expected)
            for _, plan in plans:
                self.assertTrue(self.editor._reuse_proof(scope.trial._branch(), scope.request, plan))
                self.assertTrue(self.editor._reuse_proof(trial._branch(), goal, scope.translate(plan)))
            return plans[0][1] if plans else None

    def test_auxiliary_term_with_a_bound_argument(self):
        for guarded in (True, False):
            theory = self.context('F[][][]', 'G[]', 'H[]', 'A[][]')
            theory.assume('[[x][R[]]:[H[F[x][y][R[y]]]][[z][A[z][F[x][t][R[t]]]]:[R[z]]]]')
            if guarded:
                theory.assume('[[w][u][G[u]][H[w]]:[A[u][w]]]')
            self.check_saturated_plan(theory, self.search._auxiliary_proposals,
                                      '[[L[]][b][G[b]]:[L[b]]]', guarded)

    def test_schematic_inputs_with_renamed_local_pins(self):
        for guarded in (True, False):
            theory = self.context('A[]', 'B[]', 'K[][][]', 'L[]', 'P[][]')
            theory.introduce('V[]', ('x',), 'K[x][w][L[w]]')
            theory.assume('[[F[]][G[]][a][A[a]][[x]:[[W[]][W[F[x]]]:[W[K[x][s][G[s]]]]]]'
                          '[[y][A[y]]:[B[G[y]]]]:[[t]:[P[a][F[t]]]]]')
            extra = '[[z][A[z]]:[B[L[z]]]]' if guarded else ''
            self.check_saturated_plan(theory, self.search._inputs_proposals,
                                      '[[u][A[u]]' + extra + ':[[v]:[P[u][V[v]]]]]', guarded)

    def test_formation_inside_a_named_term(self):
        # The declaration has three positions but its law takes two inputs.
        # The other argument is a local pin shared with the predicate body.
        for guarded in (True, False):
            theory = self.context('a', 'W[]', 'Q[]', 'T[]')
            theory.learn_definition(theory.assume(
                'E[][][]', '[A][P[]]:[[W[A]]:[Q[E[t][A][P[t]]]]]'
            ))
            if guarded:
                theory.assume('W[a]')
            theory.introduce('b', (), 'E[s][a][T[s]]')
            self.check_saturated_plan(theory, self.search._equational_proposals, '[Q[b]]', guarded)

    def test_infer_term_from_quantified_conditions(self):
        # The unknown input is absent from the conclusion. A rule returning
        # the matching condition determines both the term and a predicate.
        for name in ('Box', 'Fold'):
            for supply, guard, reverse in ((True, True, False), (True, True, True),
                                           (True, False, False), (False, True, True)):
                theory = self.context(name + '[]', 'Read[][]', 'Link[][]', 'Tag[][]', 'Goal[]')
                source = f'[[a][T[]]:[[z][Read[z][{name}[a]]]:[Link[z][a]][T[z]]]]'
                body = '[Link[w][x]]' if guard else '[Link[x][w]]'
                law = '[[x][y][[w][Read[w][y]]:' + body + '[Tag[x][w]]]:[Goal[x]]]'
                rules = [source, law] if supply else [law]
                for rule in reversed(rules) if reverse else rules:
                    theory.assume(rule)
                self.check_saturated_plan(theory, self.search._constructed_proposals,
                                          '[[x]:[Goal[x]]]', supply and guard)

    def test_fresh_output_from_local_witness_supplier(self):
        for match in (True, False):
            theory = self.context('T[][]', 'R[][]')
            predicate = 'T' if match else 'R'
            target = '[[u][[x]:[:[k][' + predicate + '[x][k]]]]:[:[w][T[u][w]]]]'
            self.check_saturated_plan(theory, self.search._constructed_proposals, target, match)

    def test_unfold_evidence_before_specialising_returned_rule(self):
        for name in ('Alias', 'Mark'):
            for guarded in (True, False):
                theory = self.context('Wrap[]', 'H[][]', 'Ready[]', 'Done[][]')
                theory.introduce(name + '[]', ('v',), 'Wrap[v]')
                theory.assume('[[t]:[[u][H[Wrap[t]][u]][Ready[u]]:[Done[t][u]]]]')
                premise = '[Ready[b]]' if guarded else '[Ready[a]]'
                target = f'[[a][b][H[{name}[a]][b]]{premise}:[Done[a][b]]]'
                self.check_saturated_plan(theory, self.search._expansion_closure_proposals,
                                          target, guarded)

    def test_related_terms_are_candidates_only(self):
        for symbol in ('F', 'G'):
            for guarded in (True, False):
                theory = self.context('P[]', 'Q[]', 'R[][]', 'K[]', symbol + '[]', 'Done[]')
                theory.assume(f'[[v][P[v]]:[R[{symbol}[v]][K[v]]]]')
                if guarded:
                    theory.assume('[[v][P[v]]:[Q[K[v]]]]')
                theory.assume('[[x][y][R[x][y]][Q[y]]:[Done[x]]]')
                self.check_saturated_plan(theory, self.search._subterm_closure_proposals,
                                          f'[[a][P[a]]:[Done[{symbol}[a]]]]', guarded)

    def test_lift_guarded_predicate_arguments(self):
        for reverse in (False, True):
            for base in (True, False):
                theory = self.context('Good[]', 'Next[]', 'Seed[]', 'Black[]')
                laws = ['[[x][T[]][Good[x]][[y][Seed[y]]:[T[y]]]'
                        '[[z][T[z]]:[T[Next[z]]]]:[T[x]]]',
                        '[[u][Good[u]]:[Good[Next[u]]]]']
                if base:
                    laws.append('[[u][Seed[u]]:[Good[u]]]')
                for law in reversed(laws) if reverse else laws:
                    theory.assume(law)
                target = ('[[x][Good[x]][[u][Seed[u]]:[Black[u]]]'
                          '[[u][Good[u]]:[Black[Next[u]]]]:[Black[x]]]')
                self.check_saturated_plan(theory, self.search._lifting_proposals, target, base)

    def test_equality_test_for_omitted_predicate_input(self):
        for symbol in ('Runs', 'Walks'):
            for conclusion in ('Seed', 'Black'):
                theory = self.context('Mark', 'Seed[]', 'Black[]', symbol + '[][]')
                theory.assume(f'[[x][y][T[][]][{symbol}[x][y]][[w][Seed[w]]:[T[Mark][w]]]:[T[x][y]]]')
                target = f'[[a][{symbol}[Mark][a]]:[{conclusion}[a]]]'
                self.check_saturated_plan(theory, self.search._lifting_proposals, target, conclusion == 'Seed')

    def test_witness_requirements_are_constraints_not_evidence(self):
        source = '[[a]:[[x][Sees[x][Box[a]]]:[Likes[x][a]]]]'
        rule = '[[a][y][[x][Sees[x][y]]:[Likes[x][a]]]:[Holds[y][a]]]'
        extra = '[[a][y][Holds[y][a]]:[Names[y]]]'
        for reverse in (False, True):
            for omit in (None, rule, extra, source):
                theory = self.context('Box[]', 'Sees[][]', 'Likes[][]', 'Holds[][]', 'Names[]')
                laws = (source, rule, extra)
                for item in reversed(laws) if reverse else laws:
                    if item != omit:
                        theory.assume(item)
                needs = '[Names[b]][Holds[b][a]]' if reverse else '[Holds[b][a]][Names[b]]'
                self.check_saturated_plan(theory, self.search._inferred_witness_proposals,
                                          '[[a]:[b]' + needs + ']', omit is None)

    def test_relation_closure_keeps_sibling_assumptions_separate(self):
        # The first implication can use R(b, F(a)). The second must derive
        # that same link from its own assumption before using transitivity.
        for symbol, reverse in (('F', False), ('Wrap', True)):
            for bridge in (True, False):
                with self.subTest(symbol=symbol, bridge=bridge):
                    theory = self.context('R[][]', 'Q[][]', symbol + '[]')
                    laws = ['[[x][y][z][R[x][y]][R[y][z]]:[R[x][z]]]']
                    if bridge:
                        laws.append('[[u][v][Q[u][v]]:[R[u][v]]]')
                    for law in reversed(laws) if reverse else laws:
                        theory.assume(law)
                    target = (f'[[a][b][R[a][b]]:[[R[b][{symbol}[a]]]:[R[a][{symbol}[a]]]]'
                              f'[[Q[b][{symbol}[a]]]:[R[a][{symbol}[a]]]]]')
                    self.check_saturated_plan(theory, self.search._scoped_subterms_proposals,
                                              target, bridge)

    def test_equation_suggests_a_term_but_still_needs_its_premise(self):
        for left, right in (('F[x]', 'F[F[x]]'), ('F[F[x]]', 'F[x]')):
            equation = f'[[T[]][T[{left}]]:[T[{right}]]]'
            for premise in ('P', 'U'):
                with self.subTest(left=left, premise=premise):
                    theory = self.context('P[]', 'U[]', 'D[]', 'Q[]', 'F[]')
                    theory.assume('[[x][P[x]]:' + equation + ']')
                    theory.assume('[[x][D[x]]' + equation + ':[Q[F[F[x]]]]]')
                    target = f'[[a][{premise}[a]][D[a]]:[Q[F[a]]]]'
                    self.check_saturated_plan(theory, self.search._scoped_subterms_proposals,
                                              target, premise == 'P')

    def test_no_policy_leak_when_an_inner_attempt_raises(self):
        def hooks():
            return (self.ada._instantiate_inference, self.ada._prepare_specialisation,
                    self.ada.argument._record, self.ada.uniform_expression,
                    self.editor._require_uniform)
        normal = hooks()
        for enabled in (False, True):
            with self.editor._uniform_scope(enabled):
                outer = hooks()
                with self.assertRaises(RuntimeError):
                    with self.policy.scope(), self.policy.scope():
                        self.assertTrue(self.ada.uniform_search_active())
                        self.assertFalse(self.ada.uniform_expression('T[P[]]', {'P[]'}))
                        raise RuntimeError('aborted')
                self.assertEqual(hooks(), outer)
            self.assertEqual(hooks(), normal)


if __name__ == '__main__':
    main()
