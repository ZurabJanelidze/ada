"""Exercise whole v60 rewrite lines from the bundled editor through Python export."""
from unittest import TestCase, main
from contextlib import ExitStack

from search_separation import ROOT, build_checker, runtime, source


class SimultaneousRewrite(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / 'public/editor/index.html').read_text()
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime(cls.bundle('60')))

    @classmethod
    def bundle(cls, version):
        return cls.html.replace(source(cls.html, 'ada-source'),
                                source(cls.html, 'ada-source-v'+version), 1)

    def document(self, givens, command, goal, *, editor=None):
        editor = editor or self.editor
        editor.ada.notebook(printing=False, mode='console')
        lines = ['Theory R', *givens, 'Theorem '+goal, 'Proof',
                 'Conclude '+command+': '+goal, 'QED']
        cache = editor.DocumentCache()
        cache.strict_insertion = True
        return editor.run_document(lines, [str(i+1) for i in range(len(lines))],
                                   seconds=0, cache=cache)

    def accepted(self, givens, command, goal):
        result = self.document(givens, command, goal)
        self.assertEqual([r['message'] for r in result['rows'] if r['status'] != 'ok'], [])
        self.assertIn('pythonTheory', result, result.get('pythonTheoryError'))
        python = result['pythonTheory']
        self.assertEqual(python.count('.rewrite('), 1)
        env = {'__name__':'editor_replay'}
        exec(python, env)
        proof = env['proof_'+str(len(givens)+3)]
        self.assertEqual(len(proof._steps), 1)
        line = result['rows'][-2]
        self.assertEqual(proof._steps[0], ('conclusion', line['value']))
        return line, python

    def test_applications_and_citation(self):
        givens = ['Formulators P(), Q(), R(), a, b',
                  'Axiom For any x, if P(x) then Q(x)',
                  'Axiom For any y, if P(y) then R(y)', 'Axiom P(a)', 'Axiom P(b)']
        row, python = self.accepted(givens, 'by @3 with a and by @4 with b and by @5',
                                    'Q(a), R(b), P(a)')
        self.assertEqual(row['value'], '[Q[a]][R[b]][P[a]]')
        self.assertEqual(python.count('ada.cite('), 1)
        self.assertEqual(python.count('ada.use('), 2)
        row, _ = self.accepted(givens, 'as in @3 and by @3 with a',
                               '[x][P[x]]:[Q[x]], Q(a)')
        self.assertEqual(row['value'], '[[x][P[x]]:[Q[x]]][Q[a]]')

    def test_publication_checker_preserves_written_selections(self):
        _, payload, _ = build_checker.engine_parts(build_checker.EDITOR, '60')
        files = payload['sources']
        bundle = ''.join(f'<script id="{tag}" type="text/plain">{files[filename]}</script>'
                         for tag, filename in [('ada-source', 'ada.py'),
                                               ('language-source', 'ada_editor_engine.py')])
        with runtime(bundle) as editor:
            command = 'Conclude as in @5 and by @3 with a and by @4 with b'
            lines = ['Theory R', 'Formulators P(), Q(), R(), a, b',
                     'Axiom For any x, if P(x) then Q(x)',
                     'Axiom For any y, if P(y) then R(y)', 'Axiom P(a)', 'Axiom P(b)',
                     'Theorem P(a), Q(a), R(b)', 'Proof !checking @7',
                     command + ': P(a), Q(a), R(b)', 'QED', 'Proof of @7 by @8']
            result = editor.run_document(lines, [str(i+1) for i in range(len(lines))], seconds=0)
            self.assertEqual([r['message'] for r in result['rows'] if r['status'] != 'ok'], [])
            self.assertIn(command, result['rows'][7]['polished']['sourceSteps'])
            self.assertEqual(result['pythonTheory'].count('.rewrite('), 1)
            exec(result['pythonTheory'], {'__name__': 'publication_replay'})

    def test_same_rule_twice_with_repetition_and_order(self):
        row, python = self.accepted(
            ['Formulators P(), Q(), R(), a, b', 'Axiom [x][P[x]]:[Q[x]][R[x]]',
             'Axiom P(a)', 'Axiom P(b)'],
            'by @3 with a taking 2, 1, 2 and by @3 with b taking 1 in order 4, 1, 2, 3',
            'Q(b), R(a), Q(a), R(a)')
        self.assertEqual(row['value'], '[Q[b]][R[a]][Q[a]][R[a]]')
        self.assertIn('order=(4, 1, 2, 3)', python)
        self.assertIn('take=(2, 1, 2)', python)

    def test_keep_an_available_condition_and_an_earlier_parameter(self):
        row, python = self.accepted(
            ['Formulators P(), Q(), R(), a', 'Axiom [x][P[x]]:[Q[x]][R[x]]', 'Axiom P(a)'],
            'by @3 with a taking 2 keeping 2 and by @4', '[P[a]]:[R[a]], P(a)')
        self.assertEqual(row['value'], '[[P[a]]:[R[a]]][P[a]]')
        self.assertIn('keep=(2,)', python)
        row, _ = self.accepted(
            ['Formulators P(), R(), a', 'Axiom [x][F[]]:[F[x]]', 'Axiom P(a)'],
            'by @3 with R() for F() keeping 1 and by @4', '[x]:[R[x]], P(a)')
        self.assertTrue(row['standard'] and row['freeSlots'])
        self.assertFalse(row.get('structureIncomplete'))

    def test_badges_inspect_every_input(self):
        for replacement, fs, standard in [('M(,)', True, True), ('(x,y) ↦ (M(x,y))', False, True),
                                          ('(x,y) ↦ (M(y,x))', False, False)]:
            with self.subTest(replacement=replacement):
                row, _ = self.accepted(
                    ['Formulators a, M(,)', 'Axiom For any F(,), F(a,a)'],
                    'by @3 with M(,) and by @3 with '+replacement, 'M(a,a), M(a,a)')
                self.assertEqual((row['freeSlots'], row['standard']), (fs, standard))
                self.assertFalse(row.get('structureIncomplete'))

    def test_same_step_does_not_supply_evidence(self):
        givens = ['Formulators P(), Q(), R(), a', 'Axiom [x][P[x]]:[Q[x]]',
                  'Axiom [x][Q[x]]:[R[x]]', 'Axiom P(a)']
        cmd = 'by @3 with a and by @4 with a'
        bad = self.document(givens, cmd, 'Q(a), R(a)')
        self.assertEqual(bad['rows'][-2]['status'], 'error')
        self.assertNotIn('pythonTheory', bad)
        row, _ = self.accepted(givens, cmd, 'Q(a), [Q[a]]:[R[a]]')
        self.assertEqual(row['value'], '[Q[a]][[Q[a]]:[R[a]]]')

    def test_witness_names_are_fresh_across_selections(self):
        for name in ['v', 't']:
            lines = ['Theory R', 'Formulators a, b, P(,)', 'Axiom [x]:[u][P[u][x]]', 'Proof',
                     f'Conclude by @3 with a calling the witness t and by @3 with b calling the witness {name}',
                     'QED']
            result = self.editor.run_document(lines, [str(i+1) for i in range(len(lines))], seconds=0)
            row = result['rows'][-2]
            if name == 't':
                self.assertEqual(row['status'], 'error')
                self.assertNotIn('pythonTheory', result)
            else:
                self.assertEqual(row['value'], '[t][P[t][a]][v][P[v][b]]')
                self.assertIn("outputs=('v',)", result['pythonTheory'])
                exec(result['pythonTheory'], {'__name__': 'witness_replay'})

    def test_pending_implicit_hypothesis_propagates(self):
        lines = ['Theory R', 'Formulators P(), Q(), R(), a, b',
                 'Axiom For any x, if P(x) then Q(x)', 'Axiom For any y, if P(y) then R(y)',
                 'Axiom P(a)', 'Theorem P(b)', 'Theorem Q(a), R(b)', 'Proof !checking @7',
                 'Conclude by @3 with a and by @4 with b: Q(a), R(b)', 'QED']
        result = self.editor.run_document(lines, [str(i+1) for i in range(len(lines))], seconds=0)
        self.assertEqual(result['rows'][-2]['dependencies'], ['6'])
        self.assertNotIn('pythonTheory', result)

    def test_invalid_selection_or_annotation_rejected(self):
        givens = ['Formulators P(), Q(), a', 'Axiom [x][P[x]]:[Q[x]]','Axiom P(a)']
        for suffix in ['and by @4', 'taking 2', 'taking 0', 'keeping 3', 'in order 3',
                       'taking 1 taking 1', 'taking 1, x', 'in order 1 and by @4']:
            with self.subTest(suffix=suffix):
                result = self.document(givens, 'by @3 with a '+suffix, 'Q(a)')
                self.assertEqual(result['rows'][-2]['status'], 'error')
                self.assertNotIn('pythonTheory', result)

    def test_old_kernel_still_requires_separate_steps(self):
        with runtime(self.bundle('59')) as editor:
            result = self.document(
                ['Formulators P(), Q(), a', 'Axiom [x][P[x]]:[Q[x]]', 'Axiom P(a)'],
                'by @3 with a and by @4', 'Q(a), P(a)', editor=editor)
            self.assertEqual(result['rows'][-2]['status'], 'error')
            self.assertNotIn('pythonTheory', result)


if __name__ == '__main__':
    main()
