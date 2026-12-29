"""Run with python -B tests/editor_leo_observations.py against the built editor."""
import ast
from unittest import TestCase, main

from search_separation import ROOT, runtime


class LeoObservations(TestCase):
    @classmethod
    def setUpClass(cls):
        worker = runtime((ROOT/'public/editor/index.html').read_text(encoding='utf-8'), kernel='61')
        cls.engine = worker.__enter__()
        cls.addClassCleanup(worker.__exit__, None, None, None)

    def check(self, step, *, alternative=False, substitution=None):
        # Principles, with the subargument written out so this test isolates
        # the choice of evidence from any inference of proof boundaries.
        commands = [
            ('1', 'Theory: Principles'), ('2', 'Theorem For any x we have x = x'),
            ('3', 'Proof !checking @2'), ('3.1', 'Let x be arbitrary'), ('3.2', 'Proof'),
            ('3.3', 'Assume v(), v(x)'), ('3.4', 'Conclude v(x)'), ('3.5', 'QED'),
            ('3.6', 'QED'), ('3.0', 'Proof of @2 by @3')]
        if alternative:
            commands.append(('4', 'Axiom For any u, t, if u=t then t=t'))
        commands.extend([
            ('5', 'Theorem For any x, y if x = y then y = x'), ('6', 'Proof !checking @5'),
            ('6.1', 'Assume x=y'), ('6.2', step),
            ('6.3', substitution or 'Prove y=x by using application of inference'), ('6.4', 'QED'),
            ('6.0', 'Proof of @5 by @6')])
        numbers, lines = map(list, zip(*commands))
        self.engine.ada.notebook(printing=False, mode='console')
        cache = self.engine.DocumentCache()
        cache.leo_observations = frozenset({'2'})
        cache.search_engine = 'leo'
        report = self.engine.run_document(lines, numbers, seconds=2, cache=cache, expand=True)
        rows = dict(zip(numbers, report['rows']))
        self.assertEqual([(n, r.get('message')) for n, r in rows.items()
                          if r['status'] != 'ok' or r.get('pending') or r.get('provisional')], [])
        self.assertEqual(rows['2']['provedBy'], '@3')
        self.assertEqual(rows['5']['provedBy'], '@6')
        self.assertIn('pythonTheory', report, report.get('pythonTheoryError'))
        python = report['pythonTheory']
        exec(python, {'__name__': 'observation_replay'})
        # The next command may also use reflexivity. Only the replay of
        # the requested y=y line can show whether Leo reused it here.
        fragment = python.split('# @6.2\n', 1)[1].split('# @6.3\n', 1)[0]
        self.assertNotIn('ada.argument(', fragment, 'Leo reproved reflexivity\n'+fragment)
        applications = [tuple(ast.literal_eval(arg) for arg in call.args)
                        for call in ast.walk(ast.parse(fragment)) if isinstance(call, ast.Call)
                        and isinstance(call.func, ast.Attribute) and call.func.attr == 'conclude']
        if substitution:
            hidden = python.split('# @6.3\n', 1)[1].split('# @6.4\n', 1)[0]
            self.assertNotIn('ada.argument(', hidden, 'Leo reproved reflexivity for x\n'+hidden)
            self.assertTrue(rows['6.3']['substitution']['reverse'])
            self.assertEqual(rows['6.3']['substitution']['equality'], 'x = y')
        return rows, applications

    def test_clearly_have_uses_the_proved_observation(self):
        # "We clearly have y=y." and the explicit reference should make
        # the very same one-argument application, without a new subproof.
        rows, explicit = self.check('Conclude by @2: y=y')
        self.assertEqual(explicit, [(rows['3']['value'][1:-1], 'y')])
        steps, inferred = self.check('Prove y=y')
        self.assertEqual(steps['6.2']['economy']['observationNumber'], '2')
        self.assertEqual(inferred, explicit)

    def test_reverse_substitution_uses_the_observation_for_both_terms(self):
        for phrase in ('from y=y by substitution', 'by substitution', 'from y=y by substitution of x'):
            with self.subTest(phrase=phrase):
                self.check('Prove y=y', substitution='Conclude that y=x '+phrase+'\ufe01')

    def test_an_explicit_reference_keeps_priority_over_an_observation(self):
        rows, calls = self.check('Conclude by @4: y=y', alternative=True)
        self.assertEqual(calls, [(rows['4']['value'][1:-1], 'x', 'y')])


if __name__ == '__main__':
    main()
