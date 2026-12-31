"""Ensure inference search explicitly assumes the empty statement only in v63."""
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


if __name__ == '__main__':
    main()
