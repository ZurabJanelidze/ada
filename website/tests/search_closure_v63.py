"""Ensure generated inference proofs use the selected kernel's closure rule."""
from unittest import TestCase, main

from search_closure_v62 import premises
from search_separation import ROOT, runtime


class SearchEmptyAssumptions(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')

    def run_checked(self, editor, lines, *, engine='leo', seconds=1):
        editor.ada.notebook(printing=False, mode='console')
        cache = editor.DocumentCache()
        cache.search_engine = engine
        result = editor.run_document(lines, [str(i+1) for i in range(len(lines))],
                                     seconds=seconds, cache=cache, expand=True)
        self.assertEqual([(r['kind'], r.get('message')) for r in result['rows']
                          if r['status'] != 'ok' or r.get('pending') or r.get('provisional')], [])
        self.assertIn('pythonTheory', result, result.get('pythonTheoryError'))
        exec(result['pythonTheory'], {'__name__': 'closure_replay'})
        return result['rows'][-1]

    def test_all_engines_explicitly_assume_nothing(self):
        with runtime(self.html, kernel='63') as editor:
            for engine in ('leo', 'anna', 'lisa', 'cole', 'jake', 'iris', 'tess'):
                for goal, expected in [('[:[:[[P[x]]:[P[x]]]]]', ['', '', '[P[x]]']),
                                       ('[:[y]]', [''])]:
                    with self.subTest(engine=engine, goal=goal):
                        row = self.run_checked(editor, ['Theory R', 'Formulators P(), x',
                                                   'Theorem ' + goal, 'Prove @3'], engine=engine)
                        self.assertEqual(row['economy']['engine'], engine)
                        self.assertEqual(list(premises(row['checkedSteps'])), expected)
                        self.assertEqual(row['sourceSteps'].count('Assume nothing'), expected.count(''))
                        if goal == '[:[y]]':
                            definition, = (s for s in row['sourceSteps'] if s.startswith('Theorem-Definition '))
                            self.assertIn(' = (:[', definition)
                            self.assertNotIn('Truth', row['proofReadings'].values())

    def test_search_explicitly_closes_empty_outputs(self):
        with runtime(self.html, kernel='63') as editor:
            for engine in ('leo', 'anna', 'lisa', 'cole', 'jake', 'iris', 'tess'):
                for goal, expected, reading in [('Truth', [''], 'Truth'), ('[:]', [''], 'Truth'),
                                                ('[:[:]]', ['', ''], 'We have Truth'),
                                                ('[[:]:]', ['[:]'], '[[:]:]'),
                                                ('[[P[x]]:]', ['[P[x]]'], '[[P[x]]:]')]:
                    with self.subTest(engine=engine, goal=goal):
                        theory = ['Theory R', 'Formulators P(), x', 'Theorem ' + goal]
                        row = self.run_checked(editor, theory + ['Prove @3'], engine=engine)
                        self.assertEqual(row['value'], '[:]' if goal == 'Truth' else goal)
                        self.assertEqual(list(premises(row['checkedSteps'])), expected)
                        self.assertIn(reading, row['proofReadings'].values())
                        steps = row['sourceSteps']
                        self.assertEqual(steps.count('Conclude nothing'), 1)
                        self.assertFalse(any(s.startswith('Theorem-Definition ') for s in steps))
                        self.run_checked(editor, theory + ['Proof !checking @3', *steps[1:],
                                                          'Proof of @3 by @4'], seconds=0)

    def test_raw_existential_is_not_truth(self):
        with runtime(self.html, kernel='63') as editor:
            theory = ['Theory R', 'Theorem [:[x]]']
            row = self.run_checked(editor, theory + ['Prove @2'])
            self.assertEqual(row['value'], '[:[x]]')
            self.assertIn('There is some x', row['proofReadings'].values())
            steps = row['sourceSteps']
            self.assertIn('Assume nothing', steps)
            self.assertNotIn('Conclude nothing', steps)
            self.run_checked(editor, theory + ['Proof !checking @2', *steps[1:],
                                              'Proof of @2 by @3'], seconds=0)

    def test_empty_conclusions_supply_no_facts(self):
        with runtime(self.html, kernel='63') as editor:
            ada = editor.ada
            ada.notebook(printing=False, mode='console')
            scope = ada.argument(auto_declare=False)
            scope.assume('P[]', 'x')
            for goal, assumption in [('[:]', ''), ('[[]:]', '[]'), ('[[][]:]', '[][]')]:
                with self.subTest(goal=goal):
                    plan = [['argument', [['assume', assumption], ['restate', '']], None]]
                    self.assertFalse(editor._reuse_proof(scope._branch(), ada.exp('[P[x]]'), plan))
                    self.assertFalse(editor._reuse_proof(scope._branch(), ada.exp('[]'), plan))
                    trial = scope._branch()
                    self.assertTrue(editor._reuse_proof(trial, ada.exp(goal), plan))
                    self.assertEqual(editor._proof_recipe(trial, 0), plan)
                    with self.assertRaises(ValueError):
                        trial.restate('P[x]')

    def test_read_back_nested_proof_without_search(self):
        with runtime(self.html, kernel='63') as editor:
            goal = '[:[[[]]:[[]]]]'
            theory = ['Theory R', 'Theorem ' + goal]
            row = self.run_checked(editor, theory + ['Prove @2'])
            self.assertEqual(row['value'], goal)
            self.assertEqual(list(premises(row['checkedSteps'])), ['', '[[]]'])
            steps = row['sourceSteps']
            self.assertEqual((steps[0], steps[-1]), ('Proof', 'QED'))
            self.assertIn('Assume nothing', steps)
            self.run_checked(editor, theory + ['Proof !checking @2', *steps[1:],
                                              'Proof of @2 by @3'], seconds=0)

    def test_replay_keeps_empty_assumption_distinct_from_no_assumption(self):
        with runtime(self.html, kernel='63') as editor:
            theory = ['Theory R', 'Formulators P(), Q(), x', 'Axiom P(x)', 'Axiom Q(x)']
            group = '[:[P[x]][Q[x]]]'
            facts = '[P[x]][Q[x]]'
            grouped = self.run_checked(editor, theory + ['Prove ' + group])
            self.assertEqual(grouped['value'], group)
            self.assertEqual(list(premises(grouped['checkedSteps'])), [''])
            ada = editor.ada
            scope = ada.argument(auto_declare=False)
            scope.assume('P[]', 'Q[]', 'x', 'P[x]', 'Q[x]')
            for explicit, target, wrong in ((True, group, facts), (False, facts, group)):
                block = [['assume', '']] if explicit else []
                plan = [['argument', [*block, ['restate', facts]], None]]
                self.assertTrue(editor._valid_saved_operations(plan))
                self.assertFalse(editor._reuse_proof(scope._branch(), ada.exp(wrong), plan))
                trial = scope._branch()
                self.assertTrue(editor._reuse_proof(trial, ada.exp(target), plan))
                self.assertEqual(editor._proof_recipe(trial, 0), plan)
            self.assertFalse(editor._valid_saved_operations([['assume', '']]))

    def test_v62_still_uses_implicit_closure(self):
        with runtime(self.html, kernel='62') as editor:
            row = self.run_checked(editor, ['Theory R', 'Prove [:[[[]]:[[]]]]'])
            self.assertEqual(list(premises(row['checkedSteps'])), ['[[]]'])
            self.assertNotIn('Assume nothing', row['sourceSteps'])

    def test_all_engines_discharge_only_the_inputs_they_use(self):
        with runtime(self.html, kernel='65') as editor:
            for engine in ('leo', 'anna', 'lisa', 'cole', 'jake', 'iris', 'tess'):
                for goal, opening in [('[[t]:[P[a]][Q[a]]]', 'Assume nothing'),
                                      ('[[x][u][P[x]]:[P[x]]]', 'Assume [x][P[x]]')]:
                    with self.subTest(engine=engine, goal=goal):
                        lines = ['Theory R', 'Formulators P(), Q(), a', 'Axiom P(a)',
                                 'Axiom Q(a)', 'Theorem ' + goal]
                        row = self.run_checked(editor, lines + ['Prove @5'], engine=engine)
                        self.assertEqual(row['value'], goal)
                        self.assertEqual(row['economy']['engine'], engine)
                        steps = row['sourceSteps']
                        self.assertEqual([s for s in steps if s.startswith(('Assume ', 'Let '))], [opening])
                        self.run_checked(editor, lines + ['Proof !checking @5', *steps[1:-1],
                                                          'Proof of @5 by @6'], seconds=0)

    def test_packaging_two_facts_for_a_rule_needs_no_arbitrary_name(self):
        # The intermediate premise is an inference. The rule's unused
        # parameter can be omitted, but its two conclusions cannot.
        with runtime(self.html, kernel='65') as editor:
            lines = ['Theory R', 'Formulators P(), Q(), R(), a', 'Axiom P(a)', 'Axiom Q(a)',
                     'Axiom [[[t]:[P[a]][Q[a]]]:[R[a]]]', 'Theorem R(a)']
            for engine in ('leo', 'cole', 'iris'):
                with self.subTest(engine=engine):
                    row = self.run_checked(editor, lines + ['Prove @6'], engine=engine)
                    self.assertEqual(list(premises(row['checkedSteps'])), [''])
                    steps = row['sourceSteps']
                    self.assertIn('Assume nothing', steps)
                    self.run_checked(editor, lines + ['Proof !checking @6', *steps[1:],
                                                      'Proof of @6 by @7'], seconds=0)

    def test_direct_selection_and_existing_proofs_have_distinct_replays(self):
        with runtime(self.html, kernel='65') as editor:
            ada = editor.ada
            ada.notebook(printing=False, mode='console')
            scope = ada.argument(auto_declare=False)
            scope.assume('P[]', 'Q[]', 'a', 'P[a]', 'Q[a]')
            exact = ada.exp('[:[P[a]][Q[a]]]')
            plan = [['argument', [['assume', '[t]']], '[P[a]][Q[a]]'], ['restate', str(exact)]]
            proposed = scope._branch()
            self.assertTrue(editor._replay_proposal(proposed, exact, plan, {}))
            self.assertEqual(editor._proof_recipe(proposed, 0),
                             [['argument', [['assume', ''], ['restate', '[P[a]][Q[a]]']], None],
                              ['restate', str(exact)]])
            saved = scope._branch()
            self.assertTrue(editor._reuse_proof(saved, exact, plan))
            self.assertEqual(editor._proof_recipe(saved, 0), plan)
            rejected = scope._branch()
            self.assertFalse(editor._replay_proposal(rejected, ada.exp('[P[a]][Q[a]]'), plan, {}))
            self.assertFalse(rejected._steps)

    def test_inner_calls_and_output_selections_count_as_uses(self):
        with runtime(self.html, kernel='65') as editor:
            inner = ['argument', [['assume', ''], ['apply', '[u]:[P[u]]', ['x'], []]], None]
            body = [['assume', '[x][f[]][t]'], inner, ['restate', '[P[a]]']]
            proposed = [['argument', body, '[f[a]]']]
            trimmed = editor._without_dummy_inputs(proposed, set())
            self.assertEqual(trimmed[0][1][0], ['assume', '[x][f[]]'])
            self.assertEqual(body[0], ['assume', '[x][f[]][t]'])

    def test_exchange_and_search_respect_old_closure_semantics(self):
        for version in ('61', '62', '63', '64', '65'):
            with self.subTest(kernel=version), runtime(self.html, kernel=version) as editor:
                ada = editor.ada
                ada.notebook(printing=False, mode='console')
                scope = ada.argument(auto_declare=False)
                scope.assume('P[]', 'Q[]', 'a', ':[P[a]][Q[a]]')
                given, target = ada.exp('[:[P[a]][Q[a]]]'), ada.exp('[:[Q[a]][P[a]]]')
                self.assertTrue(editor._derive_order(scope, given, target))
                exchange = list(premises(editor._proof_recipe(scope, 1)))
                row = self.run_checked(editor, ['Theory R', 'Formulators P(), Q(), a', 'Axiom P(a)',
                                                'Axiom Q(a)', 'Theorem [[t]:[P[a]][Q[a]]]', 'Prove @5'])
                generated = list(premises(row['checkedSteps']))
                if version == '61':
                    self.assertTrue(exchange and exchange[0] and generated and generated[0])
                else:
                    expected = [] if version == '62' else ['']
                    self.assertEqual(exchange, expected)
                    self.assertEqual(generated, expected)


if __name__ == '__main__':
    main()
