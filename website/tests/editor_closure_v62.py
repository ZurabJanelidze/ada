"""Check the v62 distinction between closing an argument and using its output."""
import json
import subprocess
from unittest import TestCase, main

from editor_implicit_publication import READER
from search_separation import ROOT, build_checker, runtime


CONTEXT = ['Theory R', 'Formulators a, P(), Q()', 'Axiom P(a)', 'Axiom If P(a) then Q(a)']
FACT = '[Q[a]]'
RULE = '[:' + FACT + ']'
STEP = 'Conclude by @4: Q(a)'
LINK = 'Proof of @5 by @6'


class EditorClosure(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.editor = (ROOT / 'public/editor/index.html').read_text()
        files = build_checker.engine_parts(build_checker.EDITOR, '62')[1]['sources']
        cls.checker = ''.join(f'<script id="{tag}" type="text/plain">{files[name]}</script>'
                              for tag, name in [('ada-source', 'ada.py'),
                                                ('language-source', 'ada_editor_engine.py')])

    def check(self, engine, lines, numbers=None, imports=(), *, valid=True):
        engine.ada.notebook(printing=False, mode='console')
        cache = engine.DocumentCache()
        cache.strict_insertion = True
        report = engine.run_document(lines, numbers or [str(i+1) for i in range(len(lines))],
                                     imports=imports, seconds=0, cache=cache)
        self.assertNotIn('importError', report)
        errors = [r.get('message') for r in report['rows']
                  if r['status'] != 'ok' or r.get('pending') or r.get('provisional')]
        if not valid:
            self.assertTrue(errors)
            self.assertNotIn('pythonTheory', report)
            return
        self.assertEqual(errors, [])
        self.assertIn('pythonTheory', report, report.get('pythonTheoryError'))
        exec(report['pythonTheory'], {'__name__': 'closure_replay'})
        return report

    def test_exactly_one_application_when_theorem_requires_it(self):
        for label, html, kernel in [('editor', self.editor, '62'), ('worker', self.checker, '53')]:
            with self.subTest(label=label), runtime(html, kernel=kernel) as engine:
                self.assertEqual(engine.ada.__version__, '62')
                for opening in ('Proof !checking @5', 'Proof'):
                    for goal in (FACT, RULE):
                        proof = ['Theorem '+goal, opening, STEP, 'QED', LINK]
                        result = self.check(engine, CONTEXT + proof)
                        self.assertEqual(result['rows'][-2]['value'], goal)
                        self.assertEqual(result['pythonTheory'].count(', apply=True)'), int(goal == FACT))
                # Older plans ended at QED, with no separate proof link.
                result = self.check(engine, CONTEXT + ['Theorem '+FACT, 'Proof', STEP, 'QED'])
                self.assertEqual(result['rows'][-1]['value'], FACT)
                # The nested proof is closed, then its full result is cited
                # in the attached proof. Only the latter needs application.
                lines = ['Theorem '+RULE, 'Proof !checking @5', 'Proof', STEP, 'QED',
                         'Conclude '+RULE, 'QED', LINK]
                result = self.check(engine, CONTEXT + lines)
                self.assertEqual([r['value'] for r in result['rows'] if r['kind'] == 'qed'], [RULE, RULE])
                self.assertEqual(result['pythonTheory'].count(', apply=True)'), 1)
                # No nonempty premise may be dropped to meet the claim.
                self.check(engine, CONTEXT + ['Theorem Q(a)', 'Proof !checking @5',
                           'Assume Q(a)', 'Conclude Q(a)', 'QED', LINK], valid=False)

    def test_standalone_argument_and_earlier_kernel(self):
        for kernel, result in [('61', FACT), ('62', RULE)]:
            with self.subTest(kernel=kernel), runtime(self.editor, kernel=kernel) as engine:
                report = self.check(engine, CONTEXT + ['Proof ', STEP, 'QED',
                                    'Theorem '+result, 'Proof of @8 by @5'])
                self.assertEqual(report['rows'][6]['value'], result)
                self.assertNotIn(', apply=True)', report['pythonTheory'])

    def test_nested_empty_premise_discharge_with_stated_result(self):
        identity = '[[[]]:[[]]]'
        closed = '[:' + identity + ']'
        lines = ['Theory R', 'Proof ', 'Proof', 'Proof', 'Assume [[]]', 'Conclude [[]]',
                 'QED !shown '+identity, 'QED !shown '+closed, 'Conclude '+closed, 'QED']
        with runtime(self.checker) as engine:
            result = self.check(engine, lines)
            self.assertEqual([r['value'] for r in result['rows'] if r['kind'] == 'qed'],
                             [identity, closed, '[:' + closed + ']'])
            self.assertNotIn(', apply=True)', result['pythonTheory'])

    def test_definition_still_registers_the_equality(self):
        with runtime(self.checker) as engine:
            for definition in (['Theorem-Definition b = a'],
                               ['Introduce !claim b = a', 'Proof !checking @5', 'Introduce b = a', 'QED', LINK]):
                result = self.check(engine, CONTEXT + definition)
                self.assertIn(', apply=True)', result['pythonTheory'])
                self.assertIn('learn_definition(', result['pythonTheory'])

    def test_imported_proof_preceding_theorem(self):
        start = ('Theory 1 (R).\nFormulators 1.1. a, P(), Q().\nAxiom 1.2. P(a).\n'
                 'Axiom 1.3. If P(a) then Q(a).\nTheorem 1.4. ')
        sources = [start + goal + '.\nProof. Conclude by Axiom 1.3: Q(a). QED.'
                   for goal in (FACT, RULE)]
        plans = json.loads(subprocess.check_output(
            ['node', '--input-type=module', '--eval', READER, *sources], cwd=ROOT, text=True))
        with runtime(self.checker) as engine:
            for goal, plan in zip((FACT, RULE), plans):
                self.check(engine, plan['lines'], plan['numbers'])
                parent = plan['exportItem']
                self.assertIn('Proof of @5 by @6.0.0', parent['lines'])
                imported = self.check(engine, ['Theory Child'], imports=[parent])
                self.assertEqual(imported['pythonTheory'].count(', apply=True)'), int(goal == FACT))


if __name__ == '__main__':
    main()
