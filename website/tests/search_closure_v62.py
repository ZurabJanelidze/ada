"""Search and executable Python replay for assumption-free closures."""
from unittest import TestCase, main

from search_separation import ROOT, runtime


def premises(steps):
    for step in steps:
        if step[0] == 'argument':
            yield from premises(step[1])
        elif step[0] == 'assume':
            yield step[1]


class SearchClosure(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')

    def check(self, editor, lines, engine='leo', seconds=1):
        editor.ada.notebook(printing=False, mode='console')
        cache = editor.DocumentCache()
        cache.search_engine = engine
        numbers = [str(i + 1) for i in range(len(lines))]
        result = editor.run_document(lines, numbers, seconds=seconds, cache=cache, expand=True)
        self.assertEqual([(n, row.get('message')) for n, row in zip(numbers, result['rows'])
                          if row['status'] != 'ok' or row.get('pending') or row.get('provisional')], [])
        self.assertIn('pythonTheory', result, result.get('pythonTheoryError'))
        exec(result['pythonTheory'], {'__name__': 'closure_replay'})
        return result['rows'][-1]

    def test_engines_keep_empty_premises_empty(self):
        with runtime(self.html, kernel='62') as editor:
            for engine in ('leo', 'anna', 'lisa', 'cole', 'jake', 'iris', 'tess'):
                for goal, expected in [('[:[:[[P[x]]:[P[x]]]]]', ['[P[x]]']), ('Truth', [])]:
                    with self.subTest(engine=engine, goal=goal):
                        row = self.check(editor, ['Theory R', 'Formulators P(), x',
                                                   'Theorem ' + goal, 'Prove @3'], engine)
                        self.assertEqual(row['economy']['engine'], engine)
                        self.assertEqual(list(premises(row['checkedSteps'])), expected)

    def test_nested_identity_and_written_proof(self):
        with runtime(self.html, kernel='62') as editor:
            goal = '[:[[[]]:[[]]]]'
            theory = ['Theory R', 'Theorem ' + goal]
            row = self.check(editor, theory + ['Prove @2'])
            self.assertEqual(row['value'], goal)
            self.assertEqual(list(premises(row['checkedSteps'])), ['[[]]'])
            steps = row['sourceSteps']
            self.assertEqual((steps[0], steps[-1]), ('Proof', 'QED'))
            self.check(editor, theory + ['Proof !checking @2', *steps[1:],
                                         'Proof of @2 by @3'], seconds=0)

    def test_grouping_and_application(self):
        with runtime(self.html, kernel='62') as editor:
            theory = ['Theory R', 'Formulators P(), Q(), x']
            goal = '[:[P[x]][Q[x]]]'
            grouped = self.check(editor, theory + ['Axiom P(x)', 'Axiom Q(x)', 'Prove ' + goal])
            self.assertEqual(grouped['value'], goal)
            self.assertEqual(list(premises(grouped['checkedSteps'])), [])
            bare = self.check(editor, theory + ['Axiom [:[P[x]]]', 'Prove [P[x]]'])
            self.assertEqual(bare['value'], '[P[x]]')
            self.assertEqual(bare['checkedSteps'][0][:2], ['apply', ':[P[x]]'])

    def test_previous_kernel_still_replays_its_own_closure(self):
        with runtime(self.html, kernel='61') as editor:
            row = self.check(editor, ['Theory R', 'Prove [:[[[]]:[[]]]]'])
            self.assertEqual(row['value'], '[:[[[]]:[[]]]]')
            self.assertEqual(len(list(premises(row['checkedSteps']))), 2)


if __name__ == '__main__':
    main()
