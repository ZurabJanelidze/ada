"""Milo ranks strategies and visible results without adding evidence."""
from contextlib import ExitStack
import importlib
import json
from types import SimpleNamespace
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime


class Milo(TestCase):
    parent = dict(alias='Basic', title='Basic', numbers=list('1234'), lines=[
        'Theory Basic', 'Formulators P(), Q(), R(), a',
        'Axiom For any x, if P(x) then Q(x)',
        'Theorem For any x, if P(x) then Q(x)',
    ])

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

    def search(self, e, lines, cache, *, numbers=None, seconds=2, imports=None):
        e.ada.notebook(printing=False, mode='console')
        cache.strict_insertion = True
        numbers = numbers or [str(i+1) for i in range(len(lines))]
        return e.run_document(lines, numbers, imports=[self.parent] if imports is None else imports,
                              seconds=seconds, cache=cache)['rows']

    def test_visible_theorems_in_an_attached_proof(self):
        e = self.editor
        lines = ['Theory More', 'Axiom P(a)', 'Theorem P(a)', 'Proof !checking @3',
                 'Theorem P(a)', 'QED', 'Proof of @3 by @4',
                 'Theorem R(a)', 'Conjecture R(a)', 'Lemma P(a)', 'Theorem Q(a)',
                 'Proof !checking @11', 'Prove @11', 'QED', 'Proof of @11 by @12']
        numbers = [str(i+1) for i in range(12)] + ['12.1', '12.2', '12.0.0']
        seen = []
        def rank(statement, number, candidates):
            seen.append((statement, number, json.loads(candidates)))
            # Even syntactically plausible replies must resolve to candidates.
            return '["Basic.4","8","11","Basic.3","Basic.4"]'
        cache = e.DocumentCache()
        cache.milo_theorems = rank
        cache.milo_advice = lambda *_: '[["Rule matching"]]'
        with patch.object(self.leo, 'propose', wraps=self.leo.propose) as engine:
            rows = self.search(e, lines, cache, numbers=numbers)
        self.assertEqual(rows[10]['status'], 'ok')
        self.assertTrue(rows[7]['pending'])
        self.assertEqual(seen, [('Theorem Q(a)', '12.1', [
            ['Basic.4', self.parent['lines'][3]], ['3', 'Theorem P(a)'], ['10', 'Lemma P(a)']])])
        # Keep the ordinary nearby lemma after Milo's checked selection.
        self.assertEqual(engine.call_args.kwargs['nearby'], ('[x][P[x]]:[Q[x]]', 'P[a]'))
        self.assertTrue(engine.call_args.kwargs['advice'])

    def test_target_boundary_and_changed_imports(self):
        e = self.editor
        seen = []
        def rank(_, number, candidates):
            seen.append(json.loads(candidates))
            return '["3","Basic.4"]'
        cache = e.DocumentCache()
        cache.milo_theorems = rank
        lines = ['Theory More', 'Axiom P(a)', 'Theorem P(a)', 'Theorem Q(a)',
                 'Theorem P(a)', 'Prove @4']
        with patch.object(self.leo, 'propose', wraps=self.leo.propose) as engine:
            self.assertEqual(self.search(e, lines, cache)[-1]['status'], 'ok')
        self.assertEqual([key for key, _ in seen[-1]], ['Basic.4', '3'])
        self.assertEqual(engine.call_args.kwargs['nearby'], ('P[a]', '[x][P[x]]:[Q[x]]'))
        # A previous analysis of Basic cannot keep a removed theorem in scope.
        changed = dict(self.parent, lines=self.parent['lines'][:2], numbers=['1', '2'])
        self.assertNotEqual(self.search(e, lines, cache, seconds=.1, imports=[changed])[-1]['status'], 'ok')
        self.assertEqual(seen[-1], [['3', 'Theorem P(a)']])

    def test_unavailable_and_invented_results_are_not_evidence(self):
        e = self.editor
        lines = ['Theory Old', 'Axiom P(a)', 'Theorem P(a)',
                 'Theory New', 'Theorem For any x, if P(x) then Q(x)',
                 'Theorem P(a)', 'Prove @6']
        for reply in ('["3","6","[P[a]]",null]', '{"3":"P(a)"}', 'invalid'):
            with self.subTest(reply=reply):
                cache = e.DocumentCache()
                seen = []
                def rank(_, number, candidates):
                    seen.extend(json.loads(candidates))
                    return reply
                cache.milo_theorems = rank
                with patch.object(self.leo, 'propose', wraps=self.leo.propose) as engine:
                    rows = self.search(e, lines, cache, seconds=.1)
                self.assertNotEqual(rows[-1]['status'], 'ok')
                self.assertEqual([key for key, _ in seen], ['Basic.4', '5'])
                self.assertNotIn('nearby', engine.call_args.kwargs)

    def test_explicit_hints_tess_and_zero_budget_skip_theorem_ranking(self):
        with runtime((ROOT / 'public/editor/index.html').read_text(), kernel='60') as e:
            for name, command, seconds in [('leo', 'Prove @4 by using @Basic.4', 2),
                                           ('tess', 'Prove @4', 2), ('leo', 'Prove @4', 0)]:
                with self.subTest(engine=name, command=command, seconds=seconds):
                    cache = e.DocumentCache()
                    cache.search_engine = name
                    cache.milo_theorems = lambda *_: self.fail('Unexpected theorem ranking')
                    lines = ['Theory More', 'Axiom P(a)', 'Theorem P(a)', 'Theorem Q(a)', command]
                    rows = self.search(e, lines, cache, seconds=seconds)
                    self.assertEqual(rows[-1]['status'] == 'ok', bool(seconds))


if __name__ == '__main__':
    main(verbosity=2)
