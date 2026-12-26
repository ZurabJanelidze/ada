"""Run with python3 -B tests/editor_assertions.py from ADA_Website."""
import unittest

from benchmark_uniform_search import run_case
from search_separation import ROOT, run, runtime


class AssertionErrors(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        context = runtime((ROOT / 'public/editor/index.html').read_text(encoding='utf-8'))
        cls.editor = context.__enter__()
        cls.addClassCleanup(context.__exit__, None, None, None)

    def error(self, body):
        row = run(self.editor, 'Theory Example', 'Theorem ' + body)[-1]
        self.assertEqual(row['status'], 'error')
        self.assertFalse(row.get('pending'))
        self.assertNotIn('belongs after', row['message'])
        detail = row['assertionError']
        self.assertIn(detail['reason'], row['message'])
        self.assertIn(detail['example'], row['message'])
        return detail

    def test_implication_chain(self):
        chain = ' if (x implies y), (y implies z) then (x implies z)'
        first = self.error('For any x, y' + chain)
        for term in ('“x implies y”', 'assertion on each side', 'parameter', 'fresh name', 'include “z”'):
            self.assertIn(term, first['reason'])
        bound = self.error('For any x, y, z' + chain)
        self.assertNotIn('include “z”', bound['reason'])
        self.assertEqual(first['example'], bound['example'])
        self.assertEqual(first['example'], 'For any x, y, z, X(), Y(), Z(), if '
                         '(X(x) implies Y(y)), (Y(y) implies Z(z)) then (X(x) implies Z(z))')
        # Independently replay the generated proof with search disabled.
        elapsed, _ = run_case(self.editor, 'leo', ['Theory Example', 'Theorem ' + first['example']], False, 2)
        self.assertIsNotNone(elapsed)

    def test_different_letters_and_inputs(self):
        direct = self.error('For any p, q, p implies q')
        self.assertEqual(direct['example'], 'For any p, q, P(), Q(), P(p) implies Q(q)')
        renamed = self.error('For all a, b, c, if (a implies b) and (b implies c) then (a implies c)')
        self.assertIn('A(a) implies C(c)', renamed['example'])
        self.assertNotIn('include “c”', renamed['reason'])
        mixed = self.error('For any x, y, if (x implies y) then Q(x) = x')
        self.assertNotIn('Q(x)', mixed['example'])

    def test_premises_conclusions_and_unfilled_slots(self):
        for body, terms in (
                ('For any x, if x then P(x)', ('premise', 'For any x', 'P(x)')),
                ('For any x, if P(x) then x', ('conclusion', '“x”', 'fresh name')),
                ('For any x, P(), if P() then P(x)', ('premise', 'P()', 'unfilled')),
                ('There is some y such that y', ('condition', 'such that', 'P(y)')),
                ('For any x, y, x ⇒ y', ('logical argument', 'P(x)'))):
            with self.subTest(body=body):
                diagnostic = self.error(body)
                for term in terms:
                    self.assertIn(term, diagnostic['reason'])
                self.assertFalse(diagnostic['example'])

    def test_valid_declarations_and_fresh_outputs(self):
        rows = run(self.editor, 'Theory Example', 'Formulators P(), Q()',
                   'Axiom For any x, if P(x) then for some y we have Q(y)',
                   'Axiom For any x, x = x')
        self.assertTrue(all(r['status'] == 'ok' and not r.get('assertionError') for r in rows))


if __name__ == '__main__':
    unittest.main()
