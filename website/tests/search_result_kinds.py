"""Proof roles affect retrieval, never evidence or verification."""
from contextlib import ExitStack
import importlib
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime


class ResultKinds(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.e = stack.enter_context(runtime((ROOT / 'public/editor/index.html').read_text()))
        cls.leo = importlib.import_module('ada_search')
        cls.anna = importlib.import_module('ada_anna')

    def check(self, lines, engine='leo', seconds=3, cache=None):
        self.e.ada.notebook(printing=False, mode='console')
        cache = cache or self.e.DocumentCache()
        cache.batch_partial = True
        cache.search_engine = engine
        return self.e.run_document(lines, [str(i+1) for i in range(len(lines))],
                                   cache=cache, seconds=seconds)['rows']

    def test_roles_and_zero_budget(self):
        for kind in ('Lemma', 'Proposition', 'Theorem', 'Corollary'):
            with self.subTest(kind=kind), patch.object(self.leo, 'propose') as leo, \
                    patch.object(self.anna, 'propose') as anna:
                start = ['Theory Example', 'Formulators a, P(), Q()', 'Axiom P(a)']
                shown = self.check(start + [kind+' P(a)'], seconds=0)[-1]
                self.assertEqual((shown['resultKind'], shown['status']), (kind.lower(), 'ok'))
                missing = self.check(start + [kind+' Q(a)', 'Prove @4'], seconds=0)
                self.assertNotEqual(missing[3]['status'], 'ok')
                self.assertNotEqual(missing[4]['status'], 'ok')
                leo.assert_not_called()
                anna.assert_not_called()

    def test_adjacent_directions_without_any_pinned_symbols(self):
        # These are the two directions needed to establish an equivalence.
        lines = ['Theory Example',
                 'Lemma For any X(), a, we have X(a) ⇒ (X(a) ∧ X(a))', 'Prove @2',
                 '# Commentary between lemmas does not break the group.',
                 'Lemma For any X(), a, we have (X(a) ∧ X(a)) ⇒ X(a)', 'Prove @5',
                 'Theorem For any X(), a, we have X(a) ⇔ (X(a) ∧ X(a))',
                 'Proof !checking @7', 'Prove @7', 'QED']
        for engine in ('leo', 'anna', 'cole', 'lisa', 'jake'):
            with self.subTest(engine=engine), patch.object(self.leo, '_nearby_proof',
                    wraps=self.leo._nearby_proof) as first:
                rows = self.check(lines, engine)
                self.assertEqual(rows[6]['status'], 'ok')
                self.assertEqual(rows[8]['economy']['engine'], engine)
                self.assertTrue(rows[8]['economy']['nearby'])
                self.assertEqual(len(first.call_args.args[1]), 2)

    def test_multiple_corollaries_and_a_changed_heading(self):
        prefix = ['Theory Example', 'Formulators a, b, P(), Q(), R()',
                  'Axiom P(a)', 'Axiom P(b)',
                  'Axiom For any x, if P(x) then Q(x)',
                  'Axiom For any x, if Q(x) then R(x)']
        for engine in ('leo', 'anna', 'cole', 'lisa', 'jake'):
            for header in ('Proposition','Theorem'):
                with self.subTest(engine=engine,header=header):
                    lines = prefix + [header+' For any x, if P(x) then R(x)', 'Prove @7',
                                      'Corollary R(a)', 'Prove @9', 'Corollary R(b)', 'Prove @11']
                    cache = self.e.DocumentCache()
                    rows = self.check(lines, engine, cache=cache)
                    for i in (9, 11):
                        self.assertTrue(rows[i]['economy']['nearby'])
                        self.assertTrue(any('@7(' in s for s in rows[i]['sourceSteps']))
                    # An edit must not leave a stale source of evidence.
                    bad = prefix[:5] + ['Axiom For any x, if R(x) then Q(x)'] + lines[6:]
                    rows = self.check(bad, engine, cache=cache, seconds=.15)
                    self.assertNotEqual(rows[-1]['status'], 'ok')

    def test_unproved_or_invisible_results_cannot_enter_the_pass(self):
        for engine in ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris'):
            with self.subTest(engine=engine), patch.object(self.leo, '_nearby_proof',
                    wraps=self.leo._nearby_proof) as first:
                lines = ['Theory Example', 'Formulators P(), Q(), a', 'Axiom P(a)',
                         'Lemma For any x, if P(x) then Q(x)', 'Theorem Q(a)', 'Prove @5']
                rows = self.check(lines, engine, .2)
                self.assertNotEqual(rows[-1]['status'], 'ok')
                first.assert_not_called()
                lines = ['Theory One','Formulators P(), a','Axiom P(a)','Lemma P(a)',
                         'Theory Two','Formulators P(), a','Corollary P(a)','Prove @7']
                self.assertNotEqual(self.check(lines, engine, .2)[-1]['status'], 'ok')
                first.assert_not_called()

    def test_older_rule_can_supply_a_lemma_condition(self):
        # The nearby lemma requires an implication which is available
        # only after specialising an older rule at the current argument.
        lines = ['Theory Example', 'Formulators P(), Q(), R(), S(), T(), U()',
                 'Axiom For any x, if P(x) then (Q(x) ⇒ R(x))',
                 'Axiom For any x, if S(x), (Q(x) ⇒ R(x)) then U(x)',
                 'Axiom For any x, if U(x) then T(x)',
                 'Lemma For any x, if S(x), (Q(x) ⇒ R(x)) then T(x)', 'Prove @6',
                 'Theorem For any x, if P(x), S(x) then T(x)', 'Prove @8']
        for engine in ('leo', 'anna', 'cole', 'lisa', 'jake'):
            with self.subTest(engine=engine):
                rows = self.check(lines, engine)
                row = rows[-1]
                self.assertEqual(row['status'], 'ok')
                self.assertTrue(row['economy'].get('nearby'))
                calls = [op for op in row['sourceSteps'] if op.startswith('Conclude @')]
                self.assertTrue(any('@3(' in op for op in calls))
                self.assertTrue(any('@6(' in op for op in calls))
                weak = lines.copy()
                weak[2] = 'Axiom For any x, if R(x) then (Q(x) ⇒ P(x))'
                self.assertNotEqual(self.check(weak, engine, .4)[-1]['status'], 'ok')

    def test_explicit_hints_take_precedence(self):
        lines = ['Theory Example', 'Formulators P(), Q(), R(), a',
                 'Axiom P(a)', 'Axiom R(a)', 'Axiom For any x, if P(x) then Q(x)',
                 'Lemma R(a)', 'Theorem Q(a)', 'Prove @7 by using @5']
        for engine in ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris'):
            with self.subTest(engine=engine), patch.object(self.leo, '_nearby_proof',
                    side_effect=AssertionError('automatic attempt on explicit hint')):
                row = self.check(lines, engine)[-1]
                self.assertEqual(row['status'], 'ok', row.get('message'))

    def test_irrelevant_lemma_leaves_general_search_available(self):
        lines = ['Theory Example', 'Formulators P(), Q(), R(), a',
                 'Axiom P(a)', 'Axiom R(a)', 'Axiom For any x, if P(x) then Q(x)',
                 'Lemma R(a)', 'Theorem Q(a)', 'Prove @7']
        for engine in ('leo', 'anna', 'cole', 'lisa', 'jake'):
            with self.subTest(engine=engine), patch.object(self.leo, '_nearby_proof',
                    wraps=self.leo._nearby_proof) as first:
                row = self.check(lines, engine)[-1]
                first.assert_called_once()
                self.assertEqual(row['status'], 'ok')
                self.assertFalse(row['economy'].get('nearby'))
                self.assertTrue(any('@5(' in s for s in row['sourceSteps']))


if __name__ == '__main__':
    main()
