"""Offline Leo scope recovery in the editor worker. No proof search or browser."""
from unittest import TestCase, main

from search_separation import ROOT, runtime


IDENTITY = 'For any x, x=x'
REFLEXIVITY = ['Assume x', 'Assume F(), F(x)', 'Conclude F(x)']


def plan(claim, body, *, leo=True):
    lines = ['Theory Scope']
    if claim != IDENTITY:
        lines.append('Formulators a, P(), Q(), R()')
    n = str(len(lines) + 1)
    numbers = [str(i + 1) for i in range(len(lines))]
    lines.extend(['Theorem '+claim, 'Proof !checking @'+n+('\ufe02' if leo else ''),
                  *body, 'QED', f'Proof of @{n} by @{n}.0.0'])
    numbers.extend([n, n+'.0.0', *(f'{n}.{i+1}' for i in range(len(body)+1)), n+'.0'])
    return lines, numbers


class ImplicitSubproofs(TestCase):
    @classmethod
    def setUpClass(cls):
        worker = runtime((ROOT/'public/editor/index.html').read_text(encoding='utf-8'), kernel='61')
        cls.engine = worker.__enter__()
        cls.addClassCleanup(worker.__exit__, None, None, None)

    def setUp(self):
        self.engine.ada.notebook(printing=False, mode='console')

    def check(self, commands, cache=None):
        lines, numbers = commands
        result = self.engine.run_document(lines[:], numbers[:], seconds=0, cache=cache, expand=True)
        self.assertEqual(len(result['rows']), len(lines))
        return result['rows']

    def recovered(self, claim, steps, expected, cache=None):
        flat = self.check(plan(claim, steps, leo=False))
        self.assertNotEqual(flat[-1]['status'], 'ok', 'The control needs no scope repair')
        commands = plan(claim, steps)
        rows = self.check(commands, cache)
        self.assertEqual([(r['kind'], r.get('message')) for r in rows
                          if r['status'] != 'ok' or r.get('pending') or r.get('provisional')], [])
        head = next(i for i, r in enumerate(rows) if r['kind'] == 'theorem')
        self.assertEqual(rows[head]['provedBy'], '@'+commands[1][head+1])
        # Addresses stay attached to the author's lines. An inferred
        # boundary belongs just before the following line, even at QED.
        markers = [(i-head-2, b) for i, r in enumerate(rows) for b in r.get('leoBoundaries', ())]
        self.assertEqual([(i, b['kind']) for i, b in markers], expected)
        self.assertTrue(all(b['status'] == 'ok' for _, b in markers))
        return rows

    def test_reflexivity_with_and_without_following_conclusion(self):
        # Without a nested assumption the proof steps pass individually,
        # but prove the wrong theorem. Only the final proof link fails.
        pair = [(1, 'proof'), (3, 'qed')]
        self.recovered(IDENTITY, REFLEXIVITY, pair)
        self.recovered(IDENTITY, REFLEXIVITY+['Conclude x=x'], pair, self.engine.DocumentCache())

    def test_nested(self):
        self.recovered('P(a) implies (Q(a) implies (R(a) implies R(a)))',
                       ['Assume P(a)', 'Assume Q(a)', 'Assume R(a)', 'Conclude R(a)'],
                       [(1, 'proof'), (2, 'proof'), (4, 'qed'), (4, 'qed')])

    def test_principles_reflexivity_discharges_one_scope_per_conclusion(self):
        # Both "We have shown" sentences remain ordinary conclusions. Each
        # cites the inference just established in the scope immediately below.
        steps = ['Let x be arbitrary', 'Assume v(), v(x)', 'Conclude v(x)',
                 'Conclude x = x', 'Conclude for any x, we have x = x']
        rows = self.recovered(IDENTITY, steps,
                              [(0, 'proof'), (1, 'proof'), (3, 'qed'), (4, 'qed')],
                              self.engine.DocumentCache())
        self.assertEqual([row['kind'] for row in rows[5:8]], ['conclude'] * 3)

    def test_siblings(self):
        claim = '(P(a) implies P(a)) and (Q(a) implies Q(a))'
        self.recovered(claim, ['Assume P(a)', 'Conclude P(a)', 'Assume Q(a)',
                               'Conclude Q(a)', 'Conclude '+claim],
                       [(0, 'proof'), (2, 'qed'), (2, 'proof'), (4, 'qed')])

    def test_valid_flat_proof_and_impossible_target_remain_unchanged(self):
        # A discharged Q(a) must never leak into the surrounding proof.
        steps = ['Assume P(a)', 'Assume Q(a)', 'Conclude Q(a)']
        cache = self.engine.DocumentCache()
        for claim, valid in [('If P(a) and Q(a) then Q(a)', True), ('If P(a) then Q(a)', False)]:
            with self.subTest(claim=claim):
                before = self.check(plan(claim, steps, leo=False))
                after = self.check(plan(claim, steps), cache)
                self.assertEqual(after[-1]['status'] == 'ok', valid)
                self.assertFalse(any(r.get('leoBoundaries') for r in after))
                for key in ('kind', 'status', 'message', 'provedBy'):
                    self.assertEqual([r.get(key) for r in after], [r.get(key) for r in before])

    def test_receipt_uses_original_commands_and_can_reopen(self):
        lines, numbers = plan(IDENTITY, REFLEXIVITY)
        positions = list(range(1, len(lines)))
        cache = self.engine.DocumentCache()
        cache.capture_groups = [(positions, True)]
        rows = self.check((lines, numbers), cache)
        receipt = rows[1]['confirmedReplay']
        self.assertEqual(receipt['commands'], [[numbers[i], lines[i]] for i in positions])
        cache = self.engine.DocumentCache()
        compact, cache.restored, cache.copies = self.engine._resume_confirmations(
            lines, numbers, [(positions, receipt)])
        reopened = self.check((compact, numbers), cache)
        self.assertTrue(all(r.get('resumed') and r['status'] == 'ok' for r in reopened[1:]))
        self.assertEqual(reopened[1]['provedBy'], '@2.0.0')


if __name__ == '__main__':
    main()
