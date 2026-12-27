"""Check v59 argument spelling, search, export and v58-compatible badges."""
from time import monotonic
from unittest import main

import free_slots_v58
from search_separation import run


class EditorArguments(free_slots_v58.FreeSlotBadge):
    kernel = '59'

    def test_search_and_explicit_application_export(self):
        for rule, goal in [
                ('For any x, if P(x) then Q(x)', 'Q(a)'),
                ('![x][P[x]]:[Q[x]]', 'Q(a)'),
                ('![x]:[![P[x]]:[Q[x]]]', 'P(a) implies Q(a)'),
                ('[x]:[[P[x]]:[Q[x]]]', '![P[a]]:[Q[a]]')]:
            for search in (False, True):
                with self.subTest(rule=rule, goal=goal, search=search):
                    self.ada.notebook(printing=False, mode='console')
                    lines = ['Theory R', 'Formulators a, P(), Q()', 'Axiom ' + rule,
                             'Axiom P(a)', 'Theorem ' + goal]
                    lines += ['Prove @5'] if search else ['Proof', 'Conclude by @3 with a: ' + goal, 'QED']
                    numbers = [str(i + 1) for i in range(len(lines))]
                    result = self.editor.run_document(lines, numbers, seconds=1 if search else 0)
                    rows = result['rows']
                    self.assertEqual([r['message'] for r in rows if r['status'] != 'ok'], [])
                    self.assertTrue(rows[-1]['freeSlots'])
                    self.assertTrue(rows[-1]['standard'])
                    self.assertIn('pythonTheory', result, result.get('pythonTheoryError'))
                    exec(result['pythonTheory'], {'__name__': 'argument_replay'})

    def test_nested_inference_index_and_matching(self):
        import ada_search as search
        for short, full in (('[P[a]]:[Q[a]]', '![P[a]]:[Q[a]]'),
                            ('[S[]][S[a]]:[S[b]]', '![S[]][S[a]]:[S[b]]')):
            self.assertEqual(search._root_key(self.ada.exp(short)), search._root_key(self.ada.exp(full)))
            solver = search._WithTheorems(self.ada.argument(), 100, monotonic() + 1)
            fixed = {'P[]', 'Q[]', 'a', 'b'}
            for pattern, target in ((short, full), (full, short)):
                self.assertEqual(list(solver._bindings(pattern, target, set(), fixed, {})), [{}])
        self.assertEqual(search._head_key('![][]:[]:[]'), '![][]:[]:[]')
        self.assertEqual(search._head_key('!P[]'), '!P[]')

    def test_no_application_without_the_condition(self):
        for marker in ('', '!'):
            rows = run(self.editor, 'Theory R', 'Formulators a, P(), Q()',
                       f'Axiom {marker}[P[a]]:[Q[a]]', 'Theorem Q(a)', 'Proof',
                       'Conclude by @3: Q(a)', 'QED')
            self.assertEqual(rows[2]['status'], 'ok')
            self.assertEqual(rows[5]['status'], 'error')


if __name__ == '__main__':
    main()
