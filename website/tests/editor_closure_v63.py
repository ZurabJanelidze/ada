"""Exercise direct closure and deliberate empty blocks in the editor and checker."""
import json
import subprocess
from unittest import TestCase, main

from editor_implicit_publication import READER
from search_separation import ROOT, build_checker, runtime


CONTEXT = ['Theory R', 'Formulators a, P(), Q()', 'Axiom P(a)', 'Axiom If P(a) then Q(a)']
STEP = 'Conclude by @4: Q(a)'
EMPTY = 'Assume nothing'
ZERO = 'Conclude nothing'
FACT = '[Q[a]]'
RULE = '[:' + FACT + ']'
OPEN = 'Proof !checking @5'
LINK = 'Proof of @5 by @6'


class ExplicitAssumptions(TestCase):
    @classmethod
    def setUpClass(cls):
        cls.editor = (ROOT / 'public/editor/index.html').read_text()
        sources = build_checker.engine_parts(build_checker.EDITOR, '63')[1]['sources']
        cls.checker = ''.join(f'<script id="{tag}" type="text/plain">{sources[name]}</script>'
                              for tag, name in [('ada-source', 'ada.py'),
                                                ('language-source', 'ada_editor_engine.py')])

    def engines(self):
        # The public checker has a single runtime, always in ada-source.
        for html, kernel in [(self.editor, '63'), (self.checker, '53')]:
            with runtime(html, kernel=kernel) as engine:
                self.assertEqual(engine.ada.__version__, '63')
                yield engine

    def check(self, engine, lines, *, numbers=None, imports=(), valid=True, projection=False, cache=None):
        engine.ada.notebook(printing=False, mode='console')
        if cache is None:
            cache = engine.DocumentCache()
        cache.strict_insertion = True
        if projection:
            cache.language_imports = []
        report = engine.run_document(lines, numbers or [str(i+1) for i in range(len(lines))],
                                     imports=imports, seconds=0, cache=cache)
        self.assertNotIn('importError', report)
        gaps = [(i, r.get('message')) for i, r in enumerate(report['rows'])
                if r['status'] != 'ok' or r.get('pending') or r.get('provisional') or r.get('gap')]
        if not valid:
            self.assertTrue(gaps)
            self.assertNotIn('pythonTheory', report)
            return report
        self.assertEqual(gaps, [])
        self.assertIn('pythonTheory', report, report.get('pythonTheoryError'))
        exec(report['pythonTheory'], {'__name__': 'closure_replay'})
        return report

    def test_empty_no_assumption_slot_and_ordinary_premise(self):
        for e in self.engines():
            for assumptions, expected in [
                    ([], FACT),
                    ([EMPTY], RULE),
                    ([EMPTY, EMPTY], RULE),
                    (['Assume []'], '[[]:[Q[a]]]'),
                    ([EMPTY, 'Assume P(a)'], '[[P[a]]:[Q[a]]]')]:
                with self.subTest(assumptions=assumptions):
                    result = self.check(e, CONTEXT + ['Proof ', *assumptions, STEP, 'QED'])
                    self.assertEqual(result['rows'][-1]['value'], expected)
                    self.assertEqual(result['pythonTheory'].count(".assume('')"), assumptions.count(EMPTY))
                    self.assertNotIn('apply=True', result['pythonTheory'])
                    self.assertNotIn('nothing', result['pythonTheory'])

    def test_empty_step_supplies_no_evidence_and_spares_other_names(self):
        for e in self.engines():
            for body in [[EMPTY], [EMPTY, 'Conclude @6'], [EMPTY, 'Conclude []'], ['Assume', STEP]]:
                self.check(e, CONTEXT + ['Proof', *body, 'QED'], valid=False)
            for declaration in ['Let nothing be arbitrary', 'Assume [nothing]']:
                r = self.check(e, CONTEXT + ['Proof', declaration, STEP, 'QED'])
                self.assertEqual(r['rows'][5]['value'], '[nothing]')

    def test_nesting_adds_only_requested_layers(self):
        identity = '[[[]]:[[]]]'
        rule = '[:' + identity + ']'
        body = ['Proof', 'Assume [[]]', 'Conclude [[]]', 'QED !shown ' + identity]
        for e in self.engines():
            for premises, expected in [([], identity), ([EMPTY], rule)]:
                lines = ['Theory R', 'Proof ', 'Proof', *premises, *body, 'QED !shown ' + expected, 'QED']
                r = self.check(e, lines)
                self.assertEqual([row['value'] for row in r['rows'] if row['kind'] == 'qed'],
                                 [identity, expected, expected])
                self.assertNotIn('apply=True', r['pythonTheory'])

    def test_empty_conclusions_and_native_slots(self):
        for e in self.engines():
            for premise, expected in [('nothing', '[:]'), ('[]', '[[]:]'),
                                      ('[][]', '[[][]:]'), ('[P[a]]', '[[P[a]]:]')]:
                step = 'Assume ' + premise
                with self.subTest(premise=premise):
                    lines = ['Theorem ' + expected, OPEN, step, ZERO, 'QED', LINK]
                    r = self.check(e, CONTEXT + lines)
                    self.assertEqual(r['rows'][-2]['value'], expected)
                    self.assertIn(".conclude('')", r['pythonTheory'])
                    body = ['Proof', 'Assume ' + expected]
                    cited = self.check(e, CONTEXT + body + ['Conclude ' + expected, 'QED'])
                    self.assertEqual(cited['rows'][-2]['value'], expected)
                    self.check(e, CONTEXT + body + ['Conclude by @6: Q(a)', 'QED'], valid=False)

    def test_zero_output_neither_leaks_previous_fact_nor_selects_missing_output(self):
        for e in self.engines():
            for previous in ([], [STEP]):
                body = ['Proof', *previous, ZERO, 'QED']
                r = self.check(e, CONTEXT + body)
                self.assertEqual(r['rows'][-1]['value'], '')
                self.assertIn(".conclude('')", r['pythonTheory'])
                inside = CONTEXT + ['Proof'] + body
                self.check(e, inside + ['Conclude Q(a)', 'QED'], valid=False)
                self.check(e, inside[:-1] + ['QED !shown Q(a)', 'QED'], valid=False)
                self.check(e, inside + [STEP, 'QED'])
            self.check(e, CONTEXT + ['Proof', 'QED'], valid=False)
            self.check(e, CONTEXT + ['Proof', EMPTY, 'QED'], valid=False)
            self.check(e, CONTEXT + ['Proof', EMPTY, ZERO, 'Conclude @7', 'QED'], valid=False)

    def test_empty_output_cannot_verify_an_attached_claim_even_on_recheck(self):
        for e in self.engines():
            child = ['Proof', ZERO, 'QED']
            nested = self.check(e, CONTEXT + ['Proof', STEP, *child, 'QED'])
            self.assertEqual(nested['rows'][-1]['value'], '')
            self.assertIn("proof_5.conclude(proof_7)", nested['pythonTheory'])
            wrapped = self.check(e, CONTEXT + ['Proof', EMPTY, STEP, *child, 'QED'])
            self.assertEqual(wrapped['rows'][-1]['value'], '[:]')
            for heading in (OPEN, 'Proof'):
                lines = CONTEXT + ['Theorem Q(a)', heading]
                cache = e.DocumentCache()
                for steps, good in [([STEP], True), ([ZERO], False),
                                    ([STEP], True), ([STEP, ZERO], False),
                                    ([STEP, *child], False), ([STEP], True),
                                    ([EMPTY, ZERO], False), ([STEP], True)]:
                    self.check(e, lines + steps + ['QED', LINK], valid=good, cache=cache)

    def test_truth_is_an_empty_inference_and_round_trips_with_its_nesting(self):
        for e in self.engines():
            refs = e._LineRefs()
            refs.bind(())
            for words, expected in [('Truth', '[:]'), ('We have Truth', '[:[:]]'),
                                    ('If Truth then Truth', '[[:]:[:]]'), ('P(Truth)', '[P[:]]'),
                                    ('There exists x', '[:[x]]')]:
                value = e._statement(words, refs, cite=True)
                self.assertEqual(value, expected)
                written = e._result_words(value, refs)
                self.assertEqual(written == 'Truth', expected == '[:]')
                self.assertEqual(e._statement(written, refs, cite=True), expected)
            self.assertNotEqual(e._statement('true', refs, cite=True), '[:]')
            refs.bind(['Truth'])
            self.assertEqual(e._statement('Truth', refs, cite=True), '[Truth]')
            self.assertNotEqual(e._result_words(e.ada.exp('[:]'), refs), 'Truth')

    def test_truth_as_an_attached_goal(self):
        for e in self.engines():
            bare = [EMPTY, ZERO]
            nested = [EMPTY, 'Proof', *bare, 'QED']
            for target, body, ok in [('Truth', bare, True), ('We have Truth', nested, True),
                                     ('[:[x]]', bare, False), ('[:[:]]', bare, False),
                                     ('Truth', [EMPTY, 'Conclude Truth'], False)]:
                lines = CONTEXT + ['Theorem ' + target, OPEN, *body, 'QED', LINK]
                r = self.check(e, lines, valid=ok)
                if ok:
                    self.assertEqual(r['rows'][-2]['language'], target)
                    self.assertNotIn('apply=True', r['pythonTheory'])

    def test_attached_proof_applies_only_an_actual_discharge(self):
        for e in self.engines():
            for target, premises, applications in [(FACT, [], 0), (RULE, [EMPTY], 0), (FACT, [EMPTY], 1)]:
                lines = CONTEXT + ['Theorem ' + target, OPEN, *premises, STEP, 'QED', LINK]
                r = self.check(e, lines)
                self.assertEqual(r['rows'][-2]['value'], target)
                self.assertEqual(r['pythonTheory'].count('apply=True'), applications)
            self.check(e, CONTEXT + ['Theorem ' + RULE, OPEN, STEP, 'QED', LINK], valid=False)
            for definition in (['Theorem-Definition b = a'],
                               ['Introduce !claim b = a', OPEN, 'Introduce b = a', 'QED', LINK]):
                replay = self.check(e, CONTEXT + definition)['pythonTheory']
                self.assertIn('learn_definition(', replay)
                self.assertNotIn('apply=True', replay)

    def test_fitch_records_a_verified_empty_step(self):
        with runtime(self.editor, kernel='63') as e:
            r = self.check(e, CONTEXT + ['Proof', EMPTY + '\ufe01', ZERO, 'QED'], projection=True)
            for mark, key, kind in [(r['rows'][5], 'emptyAssumption', 'assume'),
                                    (r['rows'][6], 'emptyConclusion', 'conclude')]:
                self.assertTrue(mark[key])
                self.assertEqual((mark['kind'], mark['value']), (kind, ''))
                self.assertNotIn('factParts', mark)
                self.assertNotIn('citation', mark)
            self.assertIn("proof_5.assume('')", r['pythonTheory'])
            self.assertIn("proof_5.conclude('')", r['pythonTheory'])

    def test_legacy_closures_unchanged(self):
        for kernel, expected in [('61', FACT), ('62', RULE)]:
            with runtime(self.editor, kernel=kernel) as e:
                r = self.check(e, CONTEXT + ['Proof', STEP, 'QED'])
                self.assertEqual(r['rows'][-1]['value'], expected)
                refs = e._LineRefs()
                refs.bind(())
                self.assertEqual(e._statement('Truth', refs, cite=True), '[:[x]]')

    def test_earlier_argument_exports_only_its_result(self):
        source = ('// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'
                  'Theory 1 (Example).\nArgument 1.1 (Base).\nProof. %s QED.\n'
                  'Argument 1.2.\nProof. %s QED.')
        truth = 'Assume nothing. Conclude nothing.'
        identity = 'Assume [[]]. Conclude [[]].'
        nested = r'\+ Assume nothing. Conclude [:] by Argument 1.1. \- Then [:[:]].'
        cases = [
            (truth, nested, '[:[:]]'),
            (truth, 'Conclude [:] by (Base).', '[:]'),
            (identity, 'Conclude [[[]]:[[]]] by Argument 1.1.', '[[[]]:[[]]]'),
            (identity, 'Assume [[]]. Conclude [[]] by Argument 1.1.', '[[[]]:[[]]]'),
            (identity, 'Conclude [[]] by Argument 1.1.', None),
            (truth, 'Conclude [:] by applying Argument 1.1.', None),
            (truth, 'Conclude [:] by Argument 1.2.', None),
            (truth, nested.replace('Then [:[:]]', 'Then [[]]'), None),
        ]
        texts = [source % (first, second)
                 for first, second, _ in cases]
        plans = json.loads(subprocess.check_output(
            ['node', '--input-type=module', '--eval', READER, *texts], cwd=ROOT, text=True))
        for engine in self.engines():
            for plan, (_, body, expected) in zip(plans, cases, strict=True):
                with self.subTest(body=body):
                    checked = self.check(engine, plan['lines'], numbers=plan['numbers'],
                                         valid=expected is not None)
                    if expected:
                        self.assertEqual(checked['rows'][-1]['value'], expected)

    def test_support_survives_a_trailing_proof_link(self):
        # The proof link has no output. It must not erase the input of
        # the theorem proof that just used the earlier argument.
        lines = ['Theory Test', 'Proof ', EMPTY, ZERO, 'QED', 'Theorem [:]',
                 'Proof !checking @3', 'Conclude Truth', 'QED', 'Proof of @3 by @4']
        numbers = ['1', '2', '2.1', '2.2', '2.3', '3', '4', '4.1', '4.2', '5']
        for engine in self.engines():
            checked = self.check(engine, lines, numbers=numbers)
            self.assertEqual(checked['rows'][5]['uses'], ['2'])

    def test_written_proofs_publish_and_import(self):
        source = ('// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\n'
                  'Theory 1 (R).\nFormulators 1.1. a, P(), Q().\nAxiom 1.2. P(a).\n'
                  'Axiom 1.3. If P(a) then Q(a).\nTheorem 1.4. ')
        cases = [(FACT, ''), (RULE, EMPTY + '. '), (RULE, 'Suppose nothing. '),
                 (FACT, EMPTY + '. '), ('[:]', EMPTY + '. '), ('Truth', EMPTY + '. ')]
        texts = [source + goal + '.\nProof. ' + command +
                 (ZERO if goal in ('[:]', 'Truth') else 'Conclude by Axiom 1.3: Q(a)') + '. QED.'
                 for goal, command in cases]
        plans = json.loads(subprocess.check_output(
            ['node', '--input-type=module', '--eval', READER, *texts], cwd=ROOT, text=True))
        with runtime(self.checker) as e:
            for plan, (goal, command) in zip(plans, cases, strict=True):
                checked = self.check(e, plan['lines'], numbers=plan['numbers'])
                imported = self.check(e, ['Theory Child'], imports=[plan['exportItem']])
                for result in (checked, imported):
                    self.assertEqual(".assume('')" in result['pythonTheory'], bool(command))
                    self.assertEqual('apply=True' in result['pythonTheory'], bool(command) and goal == FACT)


if __name__ == '__main__':
    main()
