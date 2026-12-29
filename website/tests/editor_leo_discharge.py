"""Read Leo's actual notebook prose, then check and replay it in kernel 61."""
import json
import subprocess
from unittest import TestCase, main

from search_separation import ROOT, runtime


IMPLICIT = 'Let x be any. From F(x) we can conclude F(x). Therefore, x=x.'
EXPLICIT = r'Let x be any. \+ Assuming F(x) we can conclude F(x). \- Therefore, x=x.'
THEN = r'Let x be any. \+ Assuming F(x) we get F(x). \- Then x=x.'
SHORT = 'We first suppose we have any x and then conclude x=x.'

READER = r"""
import './public/assets/argument-parser.js';
const {rows,proofPlan} = globalThis.ADAArgumentParser(process.argv[1], [], {writer:'leo'});
const {lines,numbers,blocks:[{g,begin}]} = proofPlan(rows);
// checkingPlan supplies the target and Leo reading context at verification
// time. The worker independently excludes marked proofs from scope recovery.
lines[begin]='Proof !checking @'+rows[g.claim].n+'\ufe02';
console.log(JSON.stringify({lines,numbers,source:rows.map(row=>row.line.text).join('\n')}));
"""


class LeoDischarge(TestCase):
    @classmethod
    def setUpClass(cls):
        worker = runtime((ROOT/'public/editor/index.html').read_text(encoding='utf-8'), kernel='61')
        cls.engine = worker.__enter__()
        cls.addClassCleanup(worker.__exit__, None, None, None)

    def check(self, body, seconds=0):
        source = ('Theory 1 (Identity).\nTheorem 1.1. For any x, we have x=x.\n'
                  'Proof. '+body+' QED.')
        plan = json.loads(subprocess.check_output(
            ['node', '--input-type=module', '--eval', READER, source], cwd=ROOT, text=True))
        self.assertEqual(plan['source'], source)
        self.engine.ada.notebook(printing=False, mode='console')
        return self.engine.run_document(plan['lines'], plan['numbers'], seconds=seconds,
                                        cache=self.engine.DocumentCache(), expand=True)

    def replay(self, report):
        rows = report['rows']
        self.assertEqual([(r['kind'], r.get('message')) for r in rows
                          if r['status'] != 'ok' or r.get('pending') or r.get('provisional')], [])
        self.assertEqual(rows[1].get('provedBy'), '@3')
        self.assertEqual(rows[-1]['kind'], 'prooflink')
        self.assertIn('pythonTheory', report, report.get('pythonTheoryError'))
        namespace = {'__name__': 'leo_discharge_replay'}
        exec(report['pythonTheory'], namespace)
        theory, = namespace['theories']
        ada = self.engine.ada
        self.assertFalse(ada._missing_components(ada.components(rows[1]['value']), (),
                                                 theory._fixed_tokens, known=theory._evidence()))

    def test_discharge_without_search(self):
        for body in (IMPLICIT, EXPLICIT, THEN):
            with self.subTest(body=body):
                result = self.check(body)
                self.replay(result)
                rows = result['rows']
                boundaries = [b['kind'] for r in rows for b in r.get('leoBoundaries', [])]
                self.assertEqual(boundaries, ['proof', 'qed'] if body == IMPLICIT else [])
                self.assertEqual([r['value'] for r in rows if r['kind'] == 'assume'],
                                 ['[x]', '[F[]][F[x]]'])
                self.assertTrue(any(r.get('value') == '[F[x]]' for r in rows))
                self.assertFalse(any(r.get('economy') for r in rows))

    def test_truth_wording_does_not_change_the_assumption_or_the_conclusion(self):
        for premise, result in [('F(x) is true', 'F(x)'), ('F(x)', 'F(x) is true')]:
            with self.subTest(premise=premise, result=result):
                report = self.check(f'Let x be arbitrary. Suppose {premise}. Conclude {result}. So x=x.')
                self.replay(report)
                self.assertEqual([row['value'] for row in report['rows'][4:6]], ['[F[]][F[x]]', '[F[x]]'])

    def test_equivalent_readings_confirm_with_search_off(self):
        # Vary the bound name, the presentation, and the conclusion cue
        # independently. Each iteration has a fresh theory and proof cache.
        for inner in ('we can conclude', 'we get', 'we obtain', 'we deduce that'):
            for outer in ('Then', 'Therefore,', 'Hence', 'So'):
                for start, end in (('', ''), ('\\+ ', '\\- '), ('\\subproof ', '\\qed ')):
                    body = f'Let x be arbitrary. {start}Assuming G(x) {inner} G(x). {end}{outer} x=x.'
                    with self.subTest(body=body):
                        report = self.check(body)
                        self.replay(report)
                        self.assertTrue(report['rows'][-3].get('fromDischarge'))
                        self.assertFalse(any(r.get('economy') for r in report['rows']))

    def test_invalid_conclusions_and_scope_leaks(self):
        for body in (IMPLICIT.replace('x=x', 'x=y'), THEN.replace('x=x', 'x=y'),
                     EXPLICIT.replace('x=x', 'F(x)'), THEN.replace('x=x', 'F(x)'),
                     IMPLICIT.replace('conclude F(x)', 'conclude G(x)'),
                     THEN.replace('get F(x)', 'get G(x)')):
            with self.subTest(body=body):
                rows = self.check(body)['rows']
                self.assertFalse(rows[1].get('provedBy'))
                self.assertNotEqual(rows[-1]['status'], 'ok')

    def test_no_derivation_needs_search(self):
        rows = self.check(SHORT)['rows']
        self.assertEqual(rows[3]['value'], '[x]')
        self.assertEqual(rows[4]['status'], 'miss')
        self.assertFalse(rows[1].get('provedBy'))
        result = self.check(SHORT, seconds=2)
        self.replay(result)
        self.assertTrue(result['rows'][4].get('checkedSteps'))


if __name__ == '__main__':
    main()
