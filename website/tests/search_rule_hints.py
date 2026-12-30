"""A rule can direct a real search, but cannot establish a missing premise."""

from contextlib import ExitStack
import unittest
from unittest.mock import patch

from search_separation import ROOT, runtime, source


class RuleHints(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / 'public/editor/index.html').read_text()
        html = html.replace(source(html, 'ada-source'), source(html, 'ada-source-v57'), 1)
        cls.editor = stack.enter_context(runtime(html))

    def document(self, command, engine='leo', seconds=2, replay=None):
        self.editor.ada.notebook(printing=False, mode='console')
        cache = self.editor.DocumentCache()
        cache.search_engine = engine
        if replay is not None:
            cache.replay_lines = {'6': replay}
        lines = ['Theory X', 'Formulators P(), Q(), R(), a', 'Axiom P(a)',
                 'Axiom For any x, if P(x) then Q(x)', 'Proof', command, 'QED']
        return self.editor.run_document(lines, list(map(str, range(1, len(lines)+1))),
                                        seconds=seconds, cache=cache)

    def test_checked_operations_and_replay(self):
        for command, op in (
                ('Compute P(a) by citation', 'restate'),
                ('Compute Q(a) by using application of inference and @4', 'apply'),
                ('Prove For any x, if P(x) then P(x) by closure of argument', 'argument'),
                ('Compute !choose b be such that b = a by introduction via equality', 'introduce')):
            with self.subTest(command=command):
                result = self.document(command)
                row = result['rows'][-2]
                self.assertEqual(row['status'], 'ok', row['message'])
                self.assertEqual(row['hintMode'], 'focused')
                self.assertEqual(row['checkedSteps'][0][0], op)
                self.assertTrue(result['pythonTheory'])
                exec(result['pythonTheory'], {'__name__': 'replay'})
                settled = self.document(command, seconds=0, replay=row['checkedSteps'])['rows']
                self.assertEqual(settled[-2]['status'], 'ok', settled[-2]['message'])
                self.assertEqual(settled[-1]['status'], 'ok', settled[-1]['message'])

    def test_engine_selection_and_mixed_hints(self):
        for engine in ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris'):
            with self.subTest(engine=engine):
                row = self.document('Compute Q(a) by Citation, the application of inference and @4', engine)['rows'][-2]
                self.assertEqual(row['hintRefs'], ['citation', 'application of inference', '@4'])
                self.assertEqual(row['hintMode'], 'focused')
                self.assertEqual([step[0] for step in row['checkedSteps']], ['apply'])

    def test_fallback_and_no_new_evidence(self):
        wrong = self.document('Compute Q(a) by citation')['rows'][-2]
        self.assertEqual(wrong['status'], 'ok', wrong['message'])
        self.assertEqual(wrong['hintMode'], 'general')
        self.assertEqual(wrong['checkedSteps'][0][0], 'apply')
        missing = self.document('Compute R(a) by citation and application of inference')['rows'][-2]
        self.assertEqual(missing['status'], 'miss')
        self.assertNotIn('checkedSteps', missing)
        for text in ('closure', 'citation and @99', 'introduction'):
            with self.subTest(text=text):
                row = self.document('Compute P(a) by '+text)['rows'][-2]
                self.assertEqual(row['status'], 'error')

    def test_targeted_application_chooses_the_requested_inference(self):
        # Both inferences prove Q(a). The requested one also gives R(a),
        # so the checked application distinguishes the two routes.
        for hint in ('application of @5', 'application of the @5#1',
                     '@4 and application of @5'):
            with self.subTest(hint=hint):
                self.editor.ada.notebook(printing=False, mode='console')
                lines = ['Theory X', 'Formulators P(), Q(), R(), a', 'Axiom P(a)',
                         'Axiom For any x, if P(x) then Q(x)',
                         'Axiom For any x, if P(x) then Q(x) and R(x)',
                         'Proof', 'Compute Q(a) by using '+hint, 'QED']
                result = self.editor.run_document(lines, list('12345678'), seconds=2,
                                                  cache=self.editor.DocumentCache())
                row = result['rows'][-2]
                self.assertEqual(row['status'], 'ok', row['message'])
                self.assertEqual(row['hintMode'], 'focused')
                self.assertEqual(row['checkedSteps'][0][0], 'apply')
                self.assertIn('R[', row['checkedSteps'][0][1])
                exec(result['pythonTheory'], {'__name__': 'replay'})

    def test_targeted_application_checks_scope_and_premises(self):
        bad = self.document('Compute Q(a) by application of @99')['rows'][-2]
        self.assertEqual(bad['status'], 'error')
        self.assertNotIn('checkedSteps', bad)
        missing = self.document('Compute R(a) by application of @4')['rows'][-2]
        self.assertEqual(missing['status'], 'miss')
        self.assertNotIn('checkedSteps', missing)

    def test_no_search_or_wrong_equality_during_replay(self):
        with patch.object(self.editor, '_try_rule_hint', side_effect=AssertionError('Search is disabled')):
            row = self.document('Compute Q(a) by application of inference', seconds=0)['rows'][-2]
            self.assertEqual(row['status'], 'miss')
            wrong = self.document('Compute b and b = a by introduction via equality', seconds=0,
                                  replay=[['introduce', 'c', [], 'a']])['rows'][-2]
            self.assertNotEqual(wrong['status'], 'ok')


if __name__ == '__main__':
    unittest.main()
