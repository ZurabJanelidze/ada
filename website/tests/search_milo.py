"""Milo only permutes eligible strategies and attaches observations to proposals."""
from contextlib import ExitStack
import importlib
import json
from types import SimpleNamespace
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime


class Milo(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime((ROOT / 'public/editor/index.html').read_text()))
        cls.leo = importlib.import_module('ada_search')
        cls.anna = importlib.import_module('ada_anna')
        cls.cole = importlib.import_module('ada_cole')
        cls.milo = importlib.import_module('ada_milo')

    def test_joint_planner_comes_first_without_new_methods(self):
        leo = self.leo
        candidates = (leo._branch_proposals, leo._linked_proposals, leo._expanded_proposals, leo._relay_proposals)
        cache = SimpleNamespace(milo_advice=lambda *_: '[["Linked witness search","Unfold definition"]]')
        advice = self.milo.advice_for(cache, '2', {}, statement='Theorem P')
        ordered = leo._prioritise(candidates, advice)
        self.assertEqual(ordered, (candidates[2], candidates[1], candidates[3], candidates[0]))
        self.assertCountEqual(candidates, ordered)
        for invalid in ['[["unknown"]]', '[["Rule matching", 5]]', '{}', 'bad data']:
            cache.milo_advice = lambda *_: invalid
            self.assertIsNone(self.milo.advice_for(cache, '2', {}, statement='Theorem P'))

    def test_engines_keep_separate_suggestions_and_timings(self):
        for name, module in [('leo', self.leo), ('anna', self.anna), ('cole', self.cole)]:
            with self.subTest(engine=name):
                e = self.editor
                e.ada.notebook(printing=False, mode='console')
                cache = e.DocumentCache()
                cache.search_engine = name
                seen = []
                picks = [['Rule matching'], ['Backward inference', 'Equality substitution']]
                def advise(statement, number):
                    seen.append((statement, number))
                    return json.dumps(picks)
                cache.milo_advice = advise
                lines = ['Theory Test', 'Formulators P(), Q(), a', 'Axiom P(a)',
                         'Axiom For any x, if P(x) then Q(x)', 'Theorem Q(a)', 'Prove @5']
                numbers = list('123456')
                with patch.object(module, 'propose', wraps=module.propose) as engine:
                    rows = e.run_document(lines, numbers, seconds=2, cache=cache)['rows']
                    self.assertEqual(seen, [('Theorem Q(a)', '6')])
                    self.assertTrue(engine.call_args.kwargs['advice'])
                self.assertEqual(rows[-1]['status'], 'ok')
                score = rows[-1]['economy']
                self.assertEqual(score['engine'], name)
                self.assertGreaterEqual(score['searchMillis'], 0)
                self.assertEqual(score['milo'], picks)
                self.assertIn('strategy', score)
                # Identical recommendations cannot stand in for a missing premise.
                e.ada.notebook(printing=False, mode='console')
                cache = e.DocumentCache()
                cache.search_engine, cache.milo_advice = name, advise
                rows = e.run_document([*lines[:2], 'Axiom Q(a)', *lines[3:4], 'Theorem P(a)', 'Prove @5'],
                                      numbers, seconds=.2, cache=cache)['rows']
                self.assertNotEqual(rows[-1]['status'], 'ok')

    def test_zero_budget_never_requests_suggestions(self):
        e = self.editor
        e.ada.notebook(printing=False, mode='console')
        cache = e.DocumentCache()
        cache.milo_advice = lambda *_: self.fail('Advice used by verifier')
        rows = e.run_document(['Theory Test', 'Formulators P(), a', 'Theorem P(a)', 'Prove @3'],
                              list('1234'), seconds=0, cache=cache)['rows']
        self.assertNotEqual(rows[-1]['status'], 'ok')


if __name__ == '__main__':
    main(verbosity=2)
