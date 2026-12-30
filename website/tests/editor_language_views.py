"""Run the editor worker's Python under CPython with the same command plans."""
import json
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime, source


class LanguageViews(TestCase):
    @classmethod
    def setUpClass(cls):
        html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        environment = runtime(html)
        cls.engine = environment.__enter__()
        cls.addClassCleanup(environment.__exit__, None, None, None)
        worker = source(html, 'worker')
        script = worker[worker.index('import json,gc\nimport ada'):].split('\n  `);', 1)[0]
        cls.worker = dict(_look_ahead=False, _proof_counts=None, _search_event=None,
                          _checking_line=None, _search_found=None)
        exec(script, cls.worker)

    def view(self, lines, numbers=None, imports=(), job='languages'):
        if numbers is None:
            numbers = [str(i+1) for i in range(len(lines))]
        packet = dict(id=job, lines=lines, numbers=numbers, imports=imports, seconds=0, searchLines=[])
        with patch.object(self.engine, '_guided_compute', side_effect=AssertionError('Unexpected search')):
            data = json.loads(self.worker['check_document'](json.dumps(packet)))
        self.assertNotIn('importError', data)
        self.assertEqual(len(data['rows']), len(lines))
        if job == 'languages':
            self.assertNotIn('scopes', data)
            self.assertNotIn('entries', data)
        return data

    def replay(self, result):
        self.assertNotIn('pythonTheoryError', result)
        env = {'__name__': 'checked_example'}
        exec(result['pythonTheory'], env)
        return env['theories']

    def test_nested_proof_and_citation(self):
        lines = ['Theory X', 'Theorem For any x, x = x', 'Proof !checking @2', 'Assume x',
                 'Proof', 'Let F() be such that F(x)', 'Conclude F(x)', 'QED', 'QED',
                 'Proof of @2 by @2.0.0']
        numbers = ['1', '2', '2.0.0', '2.1', '2.2.0', '2.2', '2.3', '2.4', '2.5', '2.0']
        result = self.view(lines, numbers)
        rows = result['rows']
        self.assertEqual([r['depth'] for r in rows], [0,0,0,1,1,2,2,1,0,0])
        self.assertEqual(rows[5]['value'], '[F[]][F[x]]')
        self.assertTrue(rows[6]['citation'])
        self.assertEqual(rows[4]['value'], rows[7]['value'])
        self.assertEqual(rows[2]['value'], rows[8]['value'])
        self.assertIn("proof_2_2_0.restate('[F[x]]')", result['pythonTheory'])
        self.assertEqual(self.view(lines, numbers, job=1)['pythonTheory'], result['pythonTheory'])
        self.replay(result)

    def test_specialisation(self):
        lines = ['Theory R', 'Formulators a, V(), d', 'Axiom For any F(), if F(d) then F(a)',
                 'Axiom V(d) implies V(d)', 'Theorem V(a) implies V(d)', 'Proof',
                 'Conclude by @3 with (u) ↦ (V(u) implies V(d)): V(a) implies V(d)', 'QED']
        result = self.view(lines)
        step = result['rows'][6]
        self.assertEqual(step['rule'], '[F[]][F[d]]:[F[a]]')
        self.assertEqual(step['inputs'], ['F[] ← (u) ↦ ([V[u]]:[V[d]])'])
        self.assertEqual(step['value'], '[[V[a]]:[V[d]]]')
        self.assertIn("ada.abstract(('u',), '[V[u]]:[V[d]]')", result['pythonTheory'])
        self.replay(result)

    def test_import_and_local_inheritance(self):
        lines = ['Theory Parent', 'Formulators P(), Q(), a', 'Axiom P(a)',
                 'Axiom For any F(), if F(a) then Q(a)', 'Theorem Q(a)', 'Proof',
                 'Conclude by @4 with P(): Q(a)', 'QED']
        imported = dict(alias='Parent', title='Parent', lines=lines, numbers=list('12345678'))
        local = ['Theory Child', 'Theorem Q(a)', 'Theory Grandchild', 'Inherit Theory 1',
                 'Theorem-Definition R(x) = P(x)']
        result = self.view(local, imports=[imported])
        parent, = result['languageImports']
        self.assertEqual(parent['title'], 'Parent')
        self.assertEqual(parent['numbers'], imported['numbers'])
        self.assertEqual(parent['rows'][6]['inputs'], ['F[] ← P[]'])
        self.assertEqual(parent['rows'][6]['depth'], 1)
        self.assertEqual(result['rows'][1]['value'], '[Q[a]]')
        self.assertIn('theory = ada.argument(imported_1, ', result['pythonTheory'])
        self.assertIn('theory_2 = ada.argument(theory, ', result['pythonTheory'])
        self.assertIn("proof_5.introduce('R[]', ('x',), 'P[x]')", result['pythonTheory'])
        self.assertEqual(len(self.replay(result)), 2)

    def test_gap_is_never_an_assumption_and_never_exported(self):
        lines = ['Theory R', 'Formulators P(), Q(), a', 'Axiom P(a)', 'Theorem Q(a)',
                 'Theorem P(a)', 'Theorem Q(', 'Proof', 'Assume x']
        result = self.view(lines)
        self.assertTrue(result['rows'][3]['gap'])
        self.assertEqual(result['rows'][3]['value'], '[Q[a]]')
        self.assertIn('Unclosed', result['rows'][5]['message'])
        self.assertEqual(result['rows'][7]['depth'], 1)
        self.assertIn('pythonTheoryError', result)
        code = result['pythonTheory']
        self.assertNotIn('[Q[a]]', '\n'.join(s for s in code.splitlines() if not s.startswith('#')))
        self.assertIn("theory.restate('[P[a]]')", code)
        self.assertIn("proof_7.assume('[x]')", code)
        self.assertNotIn('pythonTheory', self.view(lines, job=1))

    def test_argument_and_preview(self):
        lines = ['Argument Identity', 'Let P() be arbitrary', 'Let x be such that P(x)',
                 '# comment', 'Conclude P(x)', 'QED', 'For any y, y = y']
        result = self.view(lines)
        self.assertEqual([r['depth'] for r in result['rows']], [0,1,1,1,1,0,0])
        self.assertEqual(result['rows'][-1]['status'], 'preview')
        self.assertTrue(result['rows'][-1]['value'])
        self.assertIn('theory.end()', result['pythonTheory'])


if __name__ == '__main__':
    main()
