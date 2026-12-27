"""Compare the checked cost of handwritten, abbreviated, and generated proofs."""
import json
from unittest import TestCase, main

from search_separation import ROOT, runtime, source


class ProofCost(TestCase):
    chain = [
        'Theory Links', 'Formulators P(), Q(), R(), a, b',
        'Axiom For any x, if P(x) then Q(x)',
        'Axiom For any x, if Q(x) then R(x)',
        'Axiom P(a)',
    ]
    joint = [
        'Theory Pairs', 'Formulators P(), Q(), R(), a, b',
        'Axiom For any x, if P(x) then Q(x)',
        'Axiom For any y, if P(y) then R(y)',
        'Axiom P(a)', 'Axiom P(b)', 'Theorem Q(a), R(b)', 'Proof !checking @7',
    ]

    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')

    def check(self, e, lines, *, cache=None, seconds=0, strict=True, complete=True):
        e.ada.notebook(printing=False, mode='console')
        cache = cache or e.DocumentCache()
        cache.strict_insertion = strict
        numbers = [str(i + 1) for i in range(len(lines))]
        rows = e.run_document(lines, numbers, cache=cache, seconds=seconds)['rows']
        if complete:
            self.assertEqual([(line, r['message']) for line, r in zip(lines, rows)
                              if r['status'] != 'ok'], [])
        return rows

    def test_nested_proof_and_inline_application(self):
        lines = self.chain + [
            'Theorem For any x, if P(x) then R(x)', 'Proof !checking @6',
            'Proof', 'Assume x, P(x)', 'Proof',
            'Conclude by @3 with x', 'Conclude by @4 with x',
            'QED', 'QED', 'QED', 'Proof of @6 by @7',
            'Theorem Q(a) by @3 with a', 'Theorem as in @5',
        ]
        for kernel in ('53', '59', '60'):
            with self.subTest(kernel=kernel), runtime(self.html, kernel=kernel) as e:
                rows = self.check(e, lines)
                self.assertEqual(rows[6]['proofCost'], [2, 4])
                self.assertEqual(rows[14]['proofCost'], [2, 4])
                self.assertEqual(rows[-2]['proofCost'], [1, 1])
                self.assertEqual(rows[-1]['proofCost'], [0, 0])

    def test_joint_application_is_one_deduction_and_edit_replaces_cost(self):
        with runtime(self.html, kernel='60') as e:
            cache = e.DocumentCache()
            for commands, expected in [
                (['Conclude by @3 with a', 'Conclude by @4 with b', 'Conclude Q(a), R(b)'], [2, 2]),
                (['Conclude by @3 with a taking 1 and by @4 with b: Q(a), R(b)'], [1, 1]),
                (['Deduce by @3 with [x]%[a] and by @4 with [y]%[b]: Q(a), R(b)'], [1, 1]),
            ]:
                rows = self.check(e, self.joint + commands + ['QED', 'Proof of @7 by @8'], cache=cache)
                self.assertEqual(rows[7]['proofCost'], expected)
                self.assertEqual(rows[-2]['proofCost'], expected)
            rows = self.check(e, self.joint + ['Conclude by @999', 'QED'], cache=cache, complete=False)
            self.assertEqual(rows[-1]['status'], 'error')
            self.assertNotIn('proofCost', rows[7])
            self.assertNotIn('proofCost', rows[-1])

    def test_reordering_deductions_at_qed(self):
        lines = ['Theory Order', 'Formulators a, P(), Q(), R(), S()',
                 'Axiom If Q(a), P(a) then S(a), R(a)', 'Theorem If P(a), Q(a) then R(a), S(a)',
                 'Proof !checking @4', 'Conclude as in @3', 'QED', 'Proof of @4 by @5']
        with runtime(self.html, kernel='60') as e:
            rows = self.check(e, lines)
            self.assertEqual(rows[5]['proofCost'], [0, 0])
            self.assertEqual(rows[4]['proofCost'], [1, 1])
            self.assertEqual(rows[6]['proofCost'], [1, 1])

    def test_search_recipe_matches_compact_and_expanded_replay(self):
        with runtime(self.html, kernel='60') as e:
            import ada_search
            prefix = self.chain + ['Theorem For any x, if P(x) then R(x)']
            proof = self.check(e, prefix + ['Prove @6'], seconds=3)[-1]
            operations = proof['checkedSteps']
            expected = list(ada_search.cost(operations))
            self.assertEqual(proof['proofCost'], expected)
            cache = e.DocumentCache()
            cache.replay_lines = {'8': operations}
            for commands in (['Prove @6'], proof['proofLines'][1:-1]):
                lines = prefix + ['Proof !checking @6', *commands, 'QED', 'Proof of @6 by @7']
                rows = self.check(e, lines, cache=cache)
                self.assertEqual(rows[6]['proofCost'], expected)
                self.assertEqual(rows[-2]['proofCost'], expected)

    def test_draft_placeholder_preserves_verified_cost(self):
        with runtime(self.html, kernel='60') as e:
            lines = self.chain + ['Theorem P(b)', 'Theorem R(a)', 'Proof !checking @7',
                                  'Prove @7', 'QED', 'Proof of @7 by @8']
            rows = self.check(e, lines, seconds=3, strict=False, complete=False)
            self.assertTrue(rows[5]['pending'])
            self.assertNotIn('proofCost', rows[5])
            self.assertEqual(rows[7]['proofCost'], [2, 2])
            self.assertEqual(rows[8]['proofCost'], [2, 2])
            self.assertEqual(rows[9]['proofCost'], [2, 2])

    def test_batch_worker_updates_proof_header_across_deltas(self):
        worker = source(self.html, 'worker')
        script = worker[worker.index('import json,gc\nimport ada'):].split('\n  `);', 1)[0]
        with runtime(self.html, kernel='60'):
            env = dict(_look_ahead=False, _proof_counts=None, _search_event=None, _search_sample=None)
            exec(script, env)
            rows = []

            def send(i, cut, lines, **options):
                packet = dict(id=f'compare-{i}', batchPartial=True, strictInsertion=True,
                              cut=cut, lines=lines, numbers=[str(cut+j+1) for j in range(len(lines))],
                              seconds=0, searchLines=[])
                if not i:
                    packet['imports'] = []
                else:
                    packet['previous'] = f'compare-{i-1}'
                delta = json.loads(env['check_document'](json.dumps(dict(packet, **options))))
                rows[delta['start']:] = delta['rows']
                for k, row in delta['patches'].items():
                    rows[int(k)] = row
                self.assertTrue(all(r['status'] == 'ok' for r in rows), rows[-1])
                return delta

            end = ['QED', 'Proof of @7 by @8']
            send(0, 0, self.joint + ['Conclude by @3 with a', 'Conclude by @4 with b',
                                     'Conclude Q(a), R(b)', *end])
            self.assertEqual(rows[7]['proofCost'], [2, 2])
            delta = send(1, 8, ['Conclude by @3 with a and by @4 with b', *end])
            self.assertEqual(delta['start'], 8)
            self.assertEqual(delta['patches']['7']['proofCost'], [1, 1])
            options = dict(local=dict(first=7, restore=[], retain=[]), watchSearch=True,
                           seconds=3, searchLines=['9'])
            send(2, 8, ['Prove @7', *end], searchEngine='leo', **options)
            self.assertEqual(rows[7]['proofCost'], [2, 2])
            send(3, len(rows), [], searchEngine='tess', **options)
            self.assertEqual(rows[7]['proofCost'], [1, 1])
            self.assertEqual(rows[8]['economy']['engine'], 'tess')
            send(4, len(rows), ['Theorem Q(a)'])
            self.assertEqual(rows[7]['proofCost'], [1, 1])


if __name__ == '__main__':
    main()
