"""Check v60 search, insertion, and replay in the bundled editor."""
from contextlib import ExitStack
from unittest import TestCase, main
from unittest.mock import patch

from benchmark_uniform_search import numbers
from search_separation import ROOT, runtime, source


class SimultaneousSearch(TestCase):
    engines = ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris')
    rules = ['Theory Mixed', 'Formulators a, b, P(), Q(), R(), S()',
             'Axiom For any x, if P(x) then Q(x)', 'Axiom For any x, if P(x) then R(x)']
    facts = ['Axiom P(a)', 'Axiom P(b)']
    mixed = rules + facts + ['Theorem Q(a), R(b), P(a)']

    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.html = (ROOT / 'public/editor/index.html').read_text()
        cls.editor = stack.enter_context(runtime(cls.bundle('60')))

    @classmethod
    def bundle(cls, version):
        return cls.html.replace(source(cls.html, 'ada-source'),
                                source(cls.html, 'ada-source-v'+version), 1)

    def cache(self, engine='tess', editor=None):
        cache = (editor or self.editor).DocumentCache()
        cache.search_engine = engine
        cache.uniform_search = cache.strict_insertion = True
        return cache

    def document(self, lines, seconds, cache=None, editor=None):
        editor = editor or self.editor
        editor.ada.notebook(printing=False, mode='console')
        if cache is None:
            cache = self.cache('tess' if editor.ada.__version__ == '60' else 'leo', editor)
        return editor.run_document(lines, list(numbers(lines)), seconds=seconds, cache=cache)

    def search(self, prefix, cache=None, seconds=1, editor=None):
        lines = prefix + [f'Prove @{len(prefix)}']
        return self.document(lines, seconds, cache, editor)['rows'][-1]

    def replay(self, prefix, row, editor=None):
        self.assertEqual(row['status'], 'ok', row.get('message'))
        # A fresh manuscript with no time allowance must stand on its own.
        result = self.document(prefix + row['sourceSteps'], 0, editor=editor)
        for item in result['rows']:
            self.assertEqual(item['status'], 'ok', item.get('message'))
            self.assertFalse(item.get('pending') or item.get('provisional'))
        self.assertIn('pythonTheory', result, result.get('pythonTheoryError'))
        exec(result['pythonTheory'], {'__name__': 'replay'})
        return result['pythonTheory']

    def test_only_tess_plans_the_combined_deduction(self):
        for engine in (*self.engines, 'tess'):
            with self.subTest(engine=engine):
                row = self.search(self.mixed, self.cache(engine))
                python = self.replay(self.mixed, row)
                self.assertEqual(row['value'], '[Q[a]][R[b]][P[a]]')
                self.assertEqual(row['economy']['engine'], engine)
                self.assertTrue(row['standard'] and row['freeSlots'])
                if engine != 'tess':
                    self.assertEqual(row['economy']['selected_count'], 2)
                    self.assertNotIn('simultaneous', row['economy'])
                    self.assertNotIn('.rewrite(', python)
                    continue
                self.assertEqual(row['economy']['engineVersion'], 1)
                self.assertEqual(row['economy']['selected_count'], 1)
                self.assertEqual(row['economy']['simultaneous'], 1)
                self.assertEqual([step[0] for step in row['checkedSteps']], ['rewrite'])
                self.assertEqual(python.count('.rewrite('), 1)
                self.assertEqual(python.count('ada.use('), 2)
                self.assertEqual(python.count('ada.cite('), 1)

    def test_all_six_can_replay_a_tess_proposal_without_search(self):
        row = self.search(self.mixed)
        for engine in self.engines:
            with self.subTest(engine=engine):
                cache = self.cache(engine)
                cache.replay_lines = {'8': row['checkedSteps']}
                replayed = self.search(self.mixed, cache, 0)
                self.assertEqual(replayed['checkedSteps'], row['checkedSteps'])
                self.assertEqual(replayed['value'], row['value'])

    def test_local_assumption_is_visible_to_both_selections(self):
        prefix = self.rules + ['Theorem For any t, if P(t) then Q(t), R(t)']
        row = self.search(prefix)
        self.assertEqual(self.replay(prefix, row).count('.rewrite('), 1)
        self.assertEqual(row['economy']['selected_count'], 1)
        scope = row['checkedSteps'][0]
        self.assertEqual(scope[0], 'argument')
        self.assertEqual([step[0] for step in scope[1]], ['assume', 'rewrite'])

    def test_select_outputs_from_same_rule_with_different_inputs(self):
        prefix = (self.rules[:2] + ['Axiom [x][P[x]]:[Q[x]][R[x]]'] + self.facts
                  + ['Theorem R(a), Q(b), R(a)'])
        row = self.search(prefix)
        self.assertEqual(self.replay(prefix, row).count('.rewrite('), 1)
        self.assertEqual(row['value'], '[R[a]][Q[b]][R[a]]')
        self.assertEqual(row['economy']['selected_count'], 1)

    def test_dependent_applications_stay_in_separate_deductions(self):
        prefix = self.rules + self.facts + [
            'Axiom For any x, if Q(x) then S(x)', 'Theorem Q(a), S(a)']
        for engine in (*self.engines, 'tess'):
            with self.subTest(engine=engine):
                row = self.search(prefix, self.cache(engine))
                self.replay(prefix, row)
                self.assertEqual(row['value'], '[Q[a]][S[a]]')
                self.assertEqual(row['economy']['selected_count'], 2)

    def test_cycle_cannot_supply_its_own_first_premise(self):
        prefix = self.rules + ['Axiom For any x, if Q(x) then P(x)', 'Theorem Q(a), R(a)']
        row = self.search(prefix, seconds=.25)
        self.assertEqual(row['status'], 'miss')
        self.assertFalse(row.get('checkedSteps') or row.get('value'))

    def test_join_two_independent_premises_for_a_single_conclusion(self):
        rules = self.rules + ['Axiom For any x, if Q(x), R(x) then S(x)']
        for nested in (False, True):
            with self.subTest(nested=nested):
                prefix = rules + (['Theorem For any t, if P(t) then S(t)'] if nested
                                  else ['Axiom P(a)', 'Theorem S(a)'])
                row = self.search(prefix)
                self.assertEqual(self.replay(prefix, row).count('.rewrite('), 1)
                self.assertEqual(row['economy']['selected_count'], 2)
                steps = row['checkedSteps']
                if nested:
                    self.assertEqual(steps[0][0], 'argument')
                    steps = steps[0][1][1:]
                self.assertEqual([step[0] for step in steps], ['rewrite', 'apply'])

    def test_join_with_no_input_visible_in_the_final_result(self):
        prefix = self.rules + ['Axiom P(b)', 'Axiom For any x, if Q(x), R(x) then S(a)',
                               'Theorem S(a)']
        row = self.search(prefix)
        self.assertEqual(self.replay(prefix, row).count('.rewrite('), 1)
        self.assertEqual(row['checkedSteps'][1][2], ['b'])
        self.assertEqual(row['economy']['selected_count'], 2)

    def test_earliest_producers_win_even_when_the_long_rule_is_first(self):
        prefix = self.rules + self.facts + [
            'Axiom For any x, if Q(x), R(x) then S(x)',
            'Axiom For any x, if P(x) then S(x)', 'Theorem Q(a), R(a), S(a)']
        row = self.search(prefix)
        self.assertEqual(self.replay(prefix, row).count('.rewrite('), 1)
        self.assertEqual(row['economy']['selected_count'], 1)
        self.assertEqual(len(row['checkedSteps'][0][1]), 3)

    def test_single_goal_can_join_two_chains_beyond_the_old_five_layer_limit(self):
        lines = ['Theory Chains', 'Formulators a, P(), Q(), R(), S(), T(), U(), V(), W()',
                 'Axiom P(a)']
        for a, b in zip('PQRSTU', 'QRSTUV'):
            lines.append(f'Axiom For any x, if {a}(x) then {b}(x)')
        lines.extend(['Axiom For any x, if P(x) then W(x)',
                      'Axiom For any x, if W(x), V(x) then W(W(x))',
                      'Theorem W(W(a))'])
        row = self.search(lines)
        self.replay(lines, row)
        self.assertEqual(row['economy']['selected_count'], 7)
        self.assertEqual(row['economy']['simultaneous'], 1)

    def test_shorter_route_can_be_outside_the_first_chain(self):
        prefix = self.rules[:1] + ['Formulators a, P(), Q(), R(), S(), Z()', 'Axiom P(a)']
        for left, right in ('PQ', 'QR', 'RS', 'PZ', 'ZS'):
            prefix.append(f'Axiom For any x, if {left}(x) then {right}(x)')
        prefix.append('Theorem Q(a), R(a), S(a)')
        row = self.search(prefix)
        self.replay(prefix, row)
        self.assertEqual(row['economy']['selected_count'], 2)
        self.assertIn('Z(a)', row['sourceSteps'][1])

    def test_joint_step_in_nested_argument_keeps_local_evidence_scoped(self):
        claim = 'Theorem [x][P[x]]:[[Q[x]]:[R[x]][S[x]]]'
        prefix = self.rules + ['Axiom For any x, if Q(x) then S(x)', claim]
        row = self.search(prefix)
        self.assertEqual(self.replay(prefix, row).count('.rewrite('), 1)
        self.assertEqual(row['economy']['selected_depth'], 2)
        changed = prefix[:-1] + ['Theorem [x][P[x]]:[[Q[x]]:[R[x]]][S[x]]']
        self.assertEqual(self.search(changed)['status'], 'miss')

    def test_inference_output_can_supply_a_premise_in_a_later_layer(self):
        prefix = self.rules + ['Axiom [x][P[x]]:[[Q[x]]:[R[x]]]',
                               'Axiom [x][[Q[x]]:[R[x]]]:[S[x]]',
                               'Theorem [t][P[t]]:[S[t]][Q[t]]']
        row = self.search(prefix)
        self.assertEqual(self.replay(prefix, row).count('.rewrite('), 2)
        self.assertEqual(row['economy']['selected_count'], 2)
        self.assertEqual(self.search(prefix[:4] + prefix[5:])['status'], 'miss')

    def test_an_earlier_inference_can_supply_both_applications_intact(self):
        prefix = self.rules[:2] + [
            'Axiom [P[a]]:[Q[a]]', 'Axiom [x][[P[x]]:[Q[x]]]:[S[x]]',
            'Axiom [x][[P[x]]:[Q[x]]]:[R[x]]', 'Theorem R(a), S(a)']
        row = self.search(prefix)
        self.assertEqual(self.replay(prefix, row).count('.rewrite('), 1)
        self.assertEqual(row['economy']['selected_count'], 1)
        changed = prefix.copy()
        changed[2] = 'Axiom [P[b]]:[Q[b]]'
        self.assertEqual(self.search(changed)['status'], 'miss')

    def test_tess_uses_its_own_search_and_respects_the_clock(self):
        import ada_search
        import ada_tess
        with patch.object(ada_search, 'propose', side_effect=AssertionError('fallback')), \
             patch.object(ada_search, '_search_anonymous', side_effect=AssertionError('fallback')):
            self.replay(self.mixed, self.search(self.mixed))
            with patch.object(ada_tess, 'monotonic', side_effect=[0, 10]):
                row = self.search(self.mixed)
                self.assertEqual(row['status'], 'miss')
                self.assertFalse(row.get('checkedSteps'))

    def test_local_predicate_renaming_is_free_slot_and_direct(self):
        prefix = ['Theory Direct',
                  'Theorem [x][y][F[]][[G[]][G[x]]:[G[y]]][F[x]]:[F[y]]']
        row = self.search(prefix)
        self.replay(prefix, row)
        self.assertEqual(row['economy']['route'], 'direct')
        self.assertTrue(row['freeSlots'])
        self.assertEqual(row['economy']['selected_count'], 1)

    def test_two_batches_reuse_prior_outputs_in_the_requested_order(self):
        prefix = self.rules + self.facts + [
            'Axiom For any x, if Q(x) then S(x)', 'Theorem R(a), Q(a), S(a), Q(a)']
        row = self.search(prefix)
        self.assertEqual(self.replay(prefix, row).count('.rewrite('), 2)
        self.assertEqual(row['value'], '[R[a]][Q[a]][S[a]][Q[a]]')
        self.assertEqual(row['economy']['simultaneous'], 2)
        self.assertEqual(row['economy']['selected_count'], 2)

    def test_cached_and_parallel_proofs_require_the_original_evidence(self):
        cache = self.cache()
        row = self.search(self.mixed, cache)
        self.assertEqual(row['checkedSteps'][0][0], 'rewrite')
        inspection = self.cache()
        inspection.inspect_expression = True
        for key, value in cache.recipes.items():
            inspection.remember(key, value)
        reused = self.search(self.mixed, inspection, 0)
        self.assertTrue(reused['reusedProof'])
        self.assertEqual(reused['sourceSteps'], row['sourceSteps'])
        parallel = self.cache('iris')
        parallel.replay_lines = {'8': row['checkedSteps']}
        accepted = self.search(self.mixed, parallel, 0)
        self.assertEqual(accepted['checkedSteps'], row['checkedSteps'])
        saved = self.cache()
        saved.structure_replay = {'8': row['checkedSteps']}
        self.assertEqual(self.search(self.mixed, saved, 0)['sourceSteps'], row['sourceSteps'])
        changed = self.mixed.copy()
        changed[5] = 'Axiom P(a)'  # No P(b) remains for the second selection.
        for cache, status in ((inspection, 'miss'), (parallel, 'miss'), (saved, 'error')):
            rejected = self.search(changed, cache, 0)
            self.assertEqual(rejected['status'], status)
            self.assertFalse(rejected.get('checkedSteps') or rejected.get('value'))

    def test_saturation_distinguishes_the_proof_from_its_enclosing_theory(self):
        prefix = ['Theory R', 'Formulators T(), P(), Q(), R(), a',
                  'Axiom T(P())', 'Axiom T(P()) implies Q(a)', 'Axiom P(a)',
                  'Axiom For any x, if P(x) then R(x)', 'Theorem Q(a), R(a)']
        row = self.search(prefix)
        # The unsaturated premise belongs to the theory. It is discharged
        # without writing it in the proof, whose only replacement is [x]%[a].
        self.assertFalse(row.get('saturation') or row.get('structureIncomplete'))
        self.assertEqual(row['checkedSteps'][0][0], 'rewrite')
        for engine in ('leo', 'jake', 'iris', 'tess'):
            with self.subTest(engine=engine):
                cache = self.cache(engine)
                cache.saturated_search = engine in ('leo', 'tess')  # Implicit for Jake and Iris.
                cache.replay_lines = {'8': row['checkedSteps']}
                result = self.document(prefix + ['Prove @7'], .5, cache)
                for premise in result['rows'][2:4]:
                    self.assertTrue(premise['saturation'])
                proof = result['rows'][-1]
                self.assertEqual(proof['status'], 'ok', proof['message'])
                self.assertEqual(proof['checkedSteps'], row['checkedSteps'])
                self.assertFalse(proof.get('saturation') or proof.get('structureIncomplete'))
                scope = {'__name__': 'v60_replay'}
                exec(result['pythonTheory'], scope)
                self.assertFalse(scope['theory'].isSaturated())
                self.assertTrue(scope['p1'].isSaturated())

    def test_v59_generates_and_replays_separate_steps(self):
        proposal = self.search(self.mixed)['checkedSteps']
        with runtime(self.bundle('59')) as editor:
            unavailable = self.search(self.mixed, self.cache('tess', editor), editor=editor)
            self.assertEqual(unavailable['status'], 'miss')
            self.assertIn('requires kernel v60', unavailable['message'])
            cache = self.cache('leo', editor)
            cache.replay_lines = {'8': proposal}
            self.assertEqual(self.search(self.mixed, cache, 0, editor)['status'], 'miss')
            row = self.search(self.mixed, editor=editor)
            self.assertNotIn('.rewrite(', self.replay(self.mixed, row, editor))
            self.assertEqual(row['economy']['selected_count'], 2)
            self.assertEqual([s[0] for s in row['checkedSteps']], ['apply', 'apply', 'restate'])


if __name__ == '__main__':
    main()
