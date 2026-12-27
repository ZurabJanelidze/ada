"""Check Deduce from manuscript references through v60 verification and Python replay."""
from contextlib import ExitStack
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest import TestCase, main

from benchmark_iris_plans import extract
from search_separation import ROOT, build_checker, runtime


class EditorDeductions(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / 'public/editor/index.html').read_text()
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime(cls.html, kernel='60'))

    def check(self, lines, numbers=None, editor=None):
        editor = editor or self.editor
        editor.ada.notebook(printing=False, mode='console')
        numbers = numbers or [str(i+1) for i in range(len(lines))]
        return editor.run_document(lines, numbers, seconds=0)

    def replay(self, report):
        self.assertEqual([r['message'] for r in report['rows'] if r['status'] != 'ok'], [])
        self.assertIn('pythonTheory', report, report.get('pythonTheoryError'))
        python = report['pythonTheory']
        self.assertEqual(python.count('.deduce('), 1)
        self.assertNotIn('.rewrite(', python)
        env = {'__name__': 'deduction_replay'}
        exec(python, env)
        proof, = [obj for name, obj in env.items() if name.startswith('proof_')]
        self.assertEqual(len(proof._steps), 1)
        return python

    def test_numbered_reference_and_replacement_list(self):
        replacements = '[[t][F[t]]%[V[t][P[t]]]][[x]%[a]]'
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'proof.ada'
            path.write_text(f'''Theory R.
Formulators 1.1. a, V(,), P().
Axiom 1.2. [x][F[]]:[F[x]].
Theorem 1.3. V(a,P(a)).
Deduce by Axiom 1.2 with {replacements}: V(a,P(a)). QED.''')
            plan = extract(path)['plan']
        command = 'Deduce by @3 with ' + replacements
        self.assertIn(command+': V(a,P(a))', plan['lines'])
        files = build_checker.engine_parts(build_checker.EDITOR, '60')[1]['sources']
        checker = ''.join(f'<script id="{tag}" type="text/plain">{files[name]}</script>'
                          for tag, name in [('ada-source', 'ada.py'),
                                            ('language-source', 'ada_editor_engine.py')])
        for mode in ('editor', 'checker'):
            with self.subTest(mode=mode), ExitStack() as stack:
                editor = self.editor if mode == 'editor' else stack.enter_context(runtime(checker))
                report = self.check(plan['lines'], plan['numbers'], editor)
                self.assertIn(repr(replacements), self.replay(report))
                self.assertIn(command, report['rows'][4]['polished']['sourceSteps'])
                self.assertEqual(report['rows'][5]['value'], '[V[a][P[a]]]')

    def test_nested_inference_and_outer_result(self):
        report = self.check(['Theory R', 'Formulators P()', 'Axiom [x]:[P[x]]',
                             'Proof', 'Deduce by @3 with [x]%[[z]:[P[z]]]:P[[z]:[P[z]]]', 'QED'])
        self.assertIn("'[x]%[[z]:[P[z]]]'", self.replay(report))

    def test_map_arrow_remains_an_ordinary_formulator(self):
        report = self.check(['Theory R', 'Formulators P(), ↦', 'Axiom [x]:[P[x]]',
                             'Proof', 'Deduce by @3 with [x]%[↦]: P(↦)', 'QED'])
        self.assertIn("'[x]%[↦]'", self.replay(report))

    def test_no_replacement_needed(self):
        report = self.check(['Theory R', 'Formulators P(), Q(), a', 'Axiom [P[a]]:[Q[a]]',
                             'Axiom P(a)', 'Proof', 'Deduce by @3: Q(a)', 'QED'])
        self.assertIn("ada.use('[P[a]]:[Q[a]]')", self.replay(report))

    def test_combined_selection_is_one_step(self):
        report = self.check(['Theory R', 'Formulators P(), Q(), R(), a, b',
                             'Axiom [x][P[x]]:[Q[x]][R[x]]', 'Axiom P(a)', 'Proof',
                             'Deduce as in @4 and by @3 with [x]%[a] taking 2,1 '
                             'and by @3 with [x]%[b] taking 1 keeping 2 in order 2,3,1,4: '
                             'R(a), Q(a), P(a), [P[b]]:[Q[b]]', 'QED'])
        python = self.replay(report)
        self.assertEqual(python.count('ada.use('), 2)
        self.assertEqual(python.count('ada.cite('), 1)
        self.assertIn('order=(2, 3, 1, 4)', python)
        self.assertEqual(report['rows'][-2]['value'], '[R[a]][Q[a]][P[a]][[P[b]]:[Q[b]]]')

    def test_no_inferred_replacements_or_corrections(self):
        base = ['Theory R', 'Formulators P(), a, b', 'Axiom [x]:[P[x]]', 'Proof']
        for suffix in ('', ' with a', ' with [y]%[a]', ' with [x];[a]', ' with [x]%[b]'):
            with self.subTest(suffix=suffix):
                result = self.check([*base, 'Deduce by @3'+suffix+': P(a)', 'QED'])
                self.assertEqual(result['rows'][-2]['status'], 'error')
                self.assertNotIn('pythonTheory', result)
        with runtime(self.html, kernel='59') as old:
            result = self.check([*base, 'Deduce by @3 with [x]%[a]', 'QED'], editor=old)
            self.assertEqual(result['rows'][-2]['status'], 'error')
            self.assertNotIn('pythonTheory', result)


if __name__ == '__main__':
    main()
