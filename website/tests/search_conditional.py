"""Search may borrow earlier statements, but only strict proofs establish facts."""
from contextlib import ExitStack
import unittest

from search_separation import ROOT, runtime


class ConditionalSearch(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime((ROOT / 'public/editor/index.html').read_text()))

    def search(self, engine, prefix, goal, later=()):
        editor = self.editor
        editor.ada.notebook(printing=False, mode='console')
        cache = editor.DocumentCache()
        cache.batch_partial = True
        cache.conditional_line = '9.1'
        cache.search_lines = {cache.conditional_line}
        cache.pending_proof = None
        cache.search_engine = engine
        commands = [
            ('1', 'Theory: Example'),
            ('2', 'Formulators P(), Q(), R(), S(), c'),
            ('3', 'Axiom For any x, if Q(x) then R(x)'),
            *prefix,
            ('8', 'Theorem ' + goal),
            ('9', 'Proof !checking @8'),
            ('9.1', 'Prove @8'),
            ('9.2', 'QED'),
            ('9.0', 'Proof of @8 by @9'),
            *later,
        ]
        numbers, lines = zip(*commands)
        out = editor.run_document(list(lines), list(numbers), seconds=1, cache=cache)
        return cache.pending_proof, dict(zip(numbers, out['rows']))

    def test_invalid_paragraph_and_missing_rule_are_available_only_for_search(self):
        # The attempted proof of P(c) merely repeats its own claim.
        # The eventual search needs P(c) implicitly and uses @6 as a rule.
        prefix = [
            ('4', 'Theorem P(c)'),
            ('5', 'Proof !checking @4'),
            ('5.1', 'Conclude P(c)'),
            ('5.2', 'QED'),
            ('5.0', 'Proof of @4 by @5'),
            ('6', 'Theorem For any x, if P(x) then Q(x)'),
            ('7', 'Theorem S(c)'),
        ]
        for engine in ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris'):
            with self.subTest(engine=engine):
                pending, rows = self.search(engine, prefix, 'R(c)', [
                    ('10', 'Theorem P(c)'), ('11', 'Theorem R(c)')])
                self.assertTrue(pending)
                self.assertEqual(pending['line'], '9.1')
                self.assertEqual(set(pending['needs']), {'4', '6'})
                self.assertTrue(pending['recipe'])
                self.assertEqual(pending['economy']['engine'], engine)
                self.assertIn('@6', ' '.join(pending['writing']['sourceSteps']))
                for n in ('4', '5.1', '6', '7', '8', '9.0', '10', '11'):
                    self.assertNotEqual(rows[n]['status'], 'ok', n)

    def test_pending_definition_does_not_supply_a_free_parameter(self):
        prefix = [('4', 'Introduce !claim U = c'), ('5', 'Theorem Q(U)'), ('6', 'Axiom Q(c)')]
        pending, rows = self.search('anna', prefix, 'R(U)')
        self.assertIsNone(pending)
        self.assertNotEqual(rows['9.1']['status'], 'ok')
        self.assertIn('Theorem-Definition', rows['9.1']['message'])
        pending, rows = self.search('anna', prefix, 'R(c)')
        self.assertIsNone(pending)
        self.assertEqual(rows['9.1']['status'], 'ok')

    def test_unrelated_gap_does_not_make_an_independent_proof_pending(self):
        pending, rows = self.search('leo', [
            ('4', 'Theorem S(c)'), ('5', 'Axiom Q(c)')], 'R(c)')
        self.assertFalse(pending)
        self.assertNotEqual(rows['4']['status'], 'ok')
        for n in ('8', '9.1', '9.0'):
            self.assertEqual(rows[n]['status'], 'ok', rows[n].get('message'))

    def test_nested_restatement_remembers_the_premise_instead_of_the_goal(self):
        e = self.editor
        e.ada.notebook(printing=False, mode='console')
        cache = e.DocumentCache()
        lines = ['Theory: Example', 'Formulators P(), Q(), c',
                 'Axiom For any x, if P(x) then Q(x)', 'Theorem P(c)',
                 'Theorem For any x, Q(c)', 'Proof !checking @5',
                 'Proof', 'Let x be arbitrary', 'Conclude by @3 with c: Q(c)', 'QED',
                 'Conclude For any x, Q(c)', 'QED', 'Proof of @5 by @6']
        numbers = ['1','2','3','4','5','6','6.1.0','6.1','6.2','6.3','6.4','6.5','6.0']
        rows = e.run_document(lines, numbers, seconds=0, cache=cache)['rows']
        for i in (4, 5, 10):
            self.assertTrue(rows[i]['provisional'])
            self.assertEqual(rows[i]['dependencies'], ['4'])
        self.assertNotEqual(cache.run.rows[4]['status'], 'ok')
        # A restatement without the preceding subproof cannot establish itself.
        rows = e.run_document(lines[:6]+lines[10:], numbers[:6]+numbers[10:], seconds=0, cache=cache)['rows']
        self.assertNotEqual(rows[4]['status'], 'ok')
        self.assertNotEqual(rows[6]['status'], 'ok')

    def test_no_self_support_conjecture_or_later_premise(self):
        for engine in ('leo', 'iris'):
            with self.subTest(engine=engine):
                pending, rows = self.search(engine, [
                    ('4', 'Theorem S(c)'), ('5', 'Conjecture Q(c)')], 'R(c)',
                    [('10', 'Axiom Q(c)')])
                self.assertFalse(pending)
                self.assertNotEqual(rows['9.1']['status'], 'ok')
                self.assertNotEqual(rows['9.0']['status'], 'ok')
                self.assertEqual(rows['10']['status'], 'ok')


if __name__ == '__main__':
    unittest.main()
