"""Kernel 64 explicit citation and closure in both Leo and the publication checker."""
import json
import subprocess
from unittest import TestCase, main

import editor_closure_v63 as prior
from search_separation import ROOT, build_checker, runtime


TRUTH = ['Proof', 'Assume nothing', 'Conclude nothing', 'QED']
IDENTITY = ['Proof', 'Assume [[]]', 'Conclude [[]]', 'QED']
BASE = ['Theory Example', *TRUTH]
DISPLAY = '// @displays v1 {"writer":"leo","enabled":true,"entries":[]}\nTheory 1 (Example).\n'


def read(*texts):
    return json.loads(subprocess.check_output(
        ['node', '--input-type=module', '--eval', prior.READER, *(DISPLAY + t for t in texts)],
        cwd=ROOT, text=True))


class EarlierClosure(TestCase):
    # Every successful check executes the generated Python in a fresh notebook.
    check = prior.ExplicitAssumptions.check

    @classmethod
    def setUpClass(cls):
        cls.editor = (ROOT / 'public/editor/index.html').read_text()
        sources = build_checker.engine_parts(build_checker.EDITOR, '64')[1]['sources']
        cls.checker = ''.join(f'<script id="{tag}" type="text/plain">{sources[name]}</script>'
                              for tag, name in [('ada-source', 'ada.py'),
                                                ('language-source', 'ada_editor_engine.py')])

    def engines(self):
        for html, kernel in [(self.editor, '64'), (self.checker, '53')]:
            with runtime(html, kernel=kernel) as engine:
                self.assertEqual(engine.ada.__version__, '64')
                yield engine

    def test_bullet_boundaries_keep_quantifiers_and_inner_commas_local(self):
        prefix = 'Formulators 1.1. a, P(), Q(), R(), F(,).\nTheorem 1.2. '
        bullet = '\u200a\u2003- '
        sites = [
            ('for any x, P(x)', '[[x]:[P[x]]]'),
            ('for any x, P(x), R(x)', '[[x]:[P[x]][R[x]]]'),
            ('if R(a) then P(a), R(a)', '[[R[a]]:[P[a]][R[a]]]'),
        ]
        cases = []
        for phrase, expected in sites:
            assertions = bullet + phrase + bullet + 'F(a,a)' + bullet + 'Q(a)'
            grouped = '(' + phrase + '), F(a,a), Q(a)'
            plan, reference = read(
                prefix + 'If' + assertions + '\u200athen\u200a\u2003\u2003Q(a).\n'
                'Proof. Assume' + assertions + '.\u200aThen' + bullet + 'Q(a) by citation. QED.',
                prefix + 'If ' + grouped + ' then Q(a).\n'
                'Proof. Assume ' + grouped + '. Then Q(a) by citation. QED.')
            self.assertEqual(plan['numbers'], reference['numbers'])
            self.assertEqual(plan['lines'], reference['lines'])
            cases.append((phrase, expected, plan))
        for engine in self.engines():
            for phrase, expected, plan in cases:
                with self.subTest(phrase=phrase):
                    result = self.check(engine, plan['lines'], numbers=plan['numbers'])
                    self.assertEqual(result['rows'][2]['value'], '[' + expected + '[F[a][a]][Q[a]]:[Q[a]]]')
                    self.assertTrue(result['rows'][-3]['directCitation'])

    def test_argument_heading_replays_exact_object_without_extra_steps(self):
        source = ('Argument 1.1 (Identity).\nProof. Assume [[]]. Conclude [[]]. QED.\n'
                  'Argument 1.2.\nProof. %s QED.')
        cases = [
            ('Conclude [[[]]:[[]]] by Argument 1.1.', 'close'),
            ('By Argument 1.1, [[[]]:[[]]].', 'close'),
            ('Conclude [[[]]:[[]]] by (Identity).', 'close'),
            ('Assume [[]]. Conclude [[]] by Argument 1.1.', 'use'),
        ]
        plans = read(*(source % step for step, _ in cases))
        for e in self.engines():
            for plan, (step, op) in zip(plans, cases, strict=True):
                with self.subTest(step=step):
                    result = self.check(e, plan['lines'], numbers=plan['numbers'])
                    row = result['rows'][-2]
                    self.assertEqual(row['argumentClosure'], '2')
                    self.assertEqual(row['closureApplied'], op == 'use')
                    self.assertEqual(result['rows'][-1]['uses'], ['2'])
                    code = result['pythonTheory']
                    self.assertIn('proof_3.rewrite(ada.' + op + '(proof_2))', code)
                    self.assertEqual(code.count('proof_3.rewrite('), 1)
                    self.assertNotIn('proof_3.restate(', code)
                    imported = self.check(e, ['Theory Child'], imports=[plan['exportItem']])
                    self.assertIn('p2.rewrite(ada.' + op + '(p1))', imported['pythonTheory'])

    def test_reasons_in_prose_and_unnamed_subproof(self):
        cases = [
            (r'\+ Assume nothing. Conclude nothing by citation. \- Then [:] by closure.', 'close'),
            ('Assume [:]. By citation, [:].', 'cite'),
            ('Assume [:]. Conclude [:] by citation.', 'cite'),
        ]
        plans = read(*('Argument 1.1.\nProof. ' + step + ' QED.' for step, _ in cases))
        for e in self.engines():
            for plan, (step, op) in zip(plans, cases, strict=True):
                with self.subTest(step=step):
                    result = self.check(e, plan['lines'], numbers=plan['numbers'])
                    line = result['rows'][-2]
                    self.assertEqual(line['kind'], 'conclude')
                    if op == 'close':
                        self.assertEqual(line['argumentClosure'], '2.1')
                        self.assertIn('proof_2.rewrite(ada.close(proof_2_1))', result['pythonTheory'])
                        self.assertIn("proof_2_1.conclude('')", result['pythonTheory'])
                    else:
                        self.assertTrue(line['directCitation'])
                        self.assertNotIn('argumentClosure', line)
                        self.assertIn("proof_2.restate('[:]')", result['pythonTheory'])

    def test_duplicate_results_and_application_dependencies(self):
        for e in self.engines():
            cache = e.DocumentCache()
            for command, chosen in [('by @6: [:]\ufe01', '6'), ('by @2: [:]\ufe01', '2'),
                                    ('!closure [:]', '6')]:
                result = self.check(e, BASE + TRUTH + ['Proof', 'Conclude ' + command, 'QED'], cache=cache)
                self.assertEqual(result['rows'][-1]['uses'], [chosen])
                self.assertIn(f'proof_10.rewrite(ada.close(proof_{chosen}))', result['pythonTheory'])
            # Replacing the second proof must discard its previous handle.
            changed = BASE + IDENTITY + ['Proof', 'Conclude !closure [:]', 'QED']
            result = self.check(e, changed, cache=cache)
            self.assertEqual(result['rows'][-1]['uses'], ['2'])
            result = self.check(e, changed[:-3] + ['Axiom [[]]', 'Proof', 'Conclude by @6: [[]]\ufe01', 'QED'])
            self.assertEqual(result['rows'][-1]['uses'], ['6', '10'])
            self.assertIn('proof_11.rewrite(ada.use(proof_6))', result['pythonTheory'])

    def test_unsupported_reasons_never_degrade_to_search_or_a_different_proof(self):
        for e in self.engines():
            for body in [
                ['Axiom [:]', 'Proof', 'Conclude !closure [:]', 'QED'],
                ['Proof', 'Conclude !closure [:]', 'QED', *TRUTH],
                ['Proof', 'Conclude !citation [:]', 'QED'],
                ['Axiom [:]', 'Proof', 'Conclude !citation [x][:]', 'QED'],
                [*IDENTITY, 'Proof', 'Assume [[]]', 'Conclude !closure [[]]', 'QED'],
                [*TRUTH, *IDENTITY, 'Proof', 'Conclude by @6: [:]\ufe01', 'QED'],
                ['Proof', *TRUTH, 'QED', 'Proof', 'Conclude by @3: [:]\ufe01', 'QED'],
                [*TRUTH, 'Proof', 'Conclude by @2: [:]', 'QED'],  # forced application
            ]:
                with self.subTest(body=body):
                    self.check(e, ['Theory Example', *body], valid=False)

    def test_an_equal_fact_does_not_make_a_future_or_open_argument_accessible(self):
        source = ('Argument 1.1.\nProof. Assume nothing. Conclude nothing. QED.\n'
                  'Argument 1.2 (Current).\nProof. %s QED.\n'
                  'Argument 1.3 (Later).\nProof. Assume nothing. Conclude nothing. QED.')
        plans = read(*(source % step for step in [
            'By (Later), [:].', 'Conclude [:] by (Current).',
            'By Argument 1.2, [:].', 'Conclude [:] by Argument 1.3.',
        ]))
        for e in self.engines():
            for plan in plans:
                result = self.check(e, plan['lines'], numbers=plan['numbers'], valid=False)
                row = result['rows'][6]
                self.assertEqual(row['status'], 'error')
                self.assertNotIn('argumentClosure', row)
                self.assertNotIn('directCitation', row)

    def test_theorem_link_and_closure_inside_a_later_nested_proof(self):
        for e in self.engines():
            result = self.check(e, BASE + ['Theorem [:]', 'Proof of @6 by @2',
                                           'Proof', 'Proof', 'Conclude !closure [:]', 'QED', 'QED'])
            self.assertEqual(result['rows'][-1]['uses'], ['2'])
            self.assertIn('proof_9.rewrite(ada.close(proof_2))', result['pythonTheory'])

    def test_reopened_citations_and_proof_handles(self):
        with runtime(self.editor, kernel='64') as e:
            for body, flag in [
                (['Conclude !citation [:]'], 'directCitation'),
                (['Assume nothing', 'Conclude !citation nothing'], 'emptyConclusion'),
                (['Conclude !closure [:]'], None),
            ]:
                lines = BASE + ['Theorem [:]', 'Proof !checking @6', *body, 'QED', 'Proof of @6 by @7']
                numbers = list(map(str, range(1, len(lines)+1)))
                positions = list(range(5, len(lines)))
                cache = e.DocumentCache()
                cache.capture_groups = [(positions, True)]
                result = self.check(e, lines, cache=cache)
                receipt = result['rows'][5].get('confirmedReplay')
                if not flag:
                    # A receipt for this theorem alone cannot recreate proof_2.
                    self.assertIsNone(receipt)
                    self.assertIn('proof_7.rewrite(ada.close(proof_2))', result['pythonTheory'])
                    continue
                cache = e.DocumentCache()
                compact, cache.restored, cache.copies = e._resume_confirmations(
                    lines, numbers, [(positions, receipt)])
                resumed = self.check(e, compact, cache=cache)['rows'][-3]
                self.assertTrue(resumed['resumed'])
                self.assertTrue(resumed[flag])

    def test_later_closure_reopens_the_proof_behind_a_saved_theorem(self):
        with runtime(self.editor, kernel='64') as e:
            initial = ['Theory T', 'Theorem [:]', 'Proof !checking @2', 'Assume nothing',
                       'Conclude nothing', 'QED', 'Proof of @2 by @3']
            positions = list(range(1, len(initial)))
            cache = e.DocumentCache()
            cache.capture_groups = [(positions, True)]
            receipt = self.check(e, initial, cache=cache)['rows'][1]['confirmedReplay']
            for request in ['!closure [:]', 'by @3: [:]\ufe01']:
                lines = initial + ['Proof', 'Conclude ' + request, 'QED']
                numbers = list(map(str, range(1, len(lines)+1)))
                cache = e.DocumentCache()
                compact, cache.restored, cache.copies = e._resume_confirmations(
                    lines, numbers, [(positions, receipt)])
                result = self.check(e, compact, cache=cache)
                self.assertEqual(result['rows'][-2]['argumentClosure'], '3')
                self.assertIn('proof_8.rewrite(ada.close(proof_3))', result['pythonTheory'])

    def test_legacy_editor_preserves_prior_interpretations(self):
        with runtime(self.editor, kernel='63') as e:
            result = self.check(e, BASE + ['Proof', 'Conclude by @2: [:]\ufe01', 'QED'])
            self.assertIn("proof_6.restate('[:]')", result['pythonTheory'])
            self.assertNotIn('argumentClosure', result['rows'][-2])
            self.check(e, BASE + ['Proof', 'Conclude !closure [:]', 'QED'], valid=False)
            def prior_search(command):
                lines = BASE + ['Proof', command, 'QED']
                return e.run_document(lines, list(map(str, range(1, 9))),
                                      seconds=0, cache=e.DocumentCache())['rows'][-2]
            self.assertEqual(prior_search('Conclude !citation [:]'), prior_search('Prove [:] by using citation'))


if __name__ == '__main__':
    main()
