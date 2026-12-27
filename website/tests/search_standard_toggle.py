"""Exercise standard specialisation in the bundled editor, including replay."""
from contextlib import ExitStack
import importlib
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime, source


class StandardSearch(TestCase):
    engines = ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris')
    lines = ['Argument R', 'Formulators a, V(,), d', 'Assume For any F(,,), F(a,a,d)',
             'Compute V(a,a)', 'QED']
    rule = '[F[][][]]:[F[a][a][d]]'

    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / 'public/editor/index.html').read_text()
        cls.editor = stack.enter_context(runtime(html.replace(
            source(html, 'ada-source'), source(html, 'ada-source-v57'), 1)))
        cls.ada = cls.editor.ada
        cls.saturation = importlib.import_module('ada_saturation')

    def cache(self, engine='leo'):
        cache = self.editor.DocumentCache()
        cache.search_engine = engine
        cache.strict_insertion = cache.standard_search = True
        cache.uniform_search = False
        return cache

    def rows(self, cache, lines=None, seconds=.5):
        self.ada.notebook(printing=False, mode='console')
        lines = self.lines if lines is None else lines
        numbers = [str(i+1) for i in range(len(lines))]
        return self.editor.run_document(lines, numbers, cache=cache, seconds=seconds)['rows']

    def proposal(self, body):
        # Both first arguments equal a. Different maps can give the same
        # goal, so inspecting the conclusion cannot distinguish these proofs.
        value = dict(parameters=['u', 'v', 'w'], body=body)
        return [['argument', [['apply', self.rule, [value], []]], None]]

    def test_each_engine_rechecks_nested_candidates_after_a_policy_change(self):
        for engine in self.engines:
            module = importlib.import_module('ada_' + ('search' if engine == 'leo' else engine))
            cache = self.cache(engine)
            with patch.object(module, 'propose', return_value=self.proposal('V[u][u]')) as propose:
                for enabled in (False, True, False):
                    with self.subTest(engine=engine, enabled=enabled):
                        cache.standard_search = enabled
                        row = self.rows(cache)[3]
                        self.assertEqual(row['status'], 'miss' if enabled else 'ok')
                        self.assertEqual(bool(row.get('checkedSteps')), not enabled)
                self.assertEqual(propose.call_count, 3)

    def test_engines_can_replace_a_diagonal_proposal_with_a_standard_proof(self):
        lines = ['Theory R', 'Formulators a, b, V(,)', 'Axiom For any F(), if F(a) then F(b)',
                 'Axiom V(a,a)', 'Theorem V(b,b)', 'Prove @5']
        diagonal = [['apply', '[F[]][F[a]]:[F[b]]', [dict(parameters=['x'], body='V[x][x]')], []]]
        for engine in self.engines:
            with self.subTest(engine=engine):
                cache = self.cache(engine)
                cache.uniform_search = True
                cache.replay_lines = {'6': diagonal}
                for enabled in (False, True):
                    cache.standard_search = enabled
                    row = self.rows(cache, lines, seconds=1)[-1]
                    self.assertEqual(row['status'], 'ok', row.get('message'))
                    self.assertIs(row['standard'], enabled)
                    self.assertEqual(row['checkedSteps'] != diagonal, enabled)

    def test_parallel_replay_and_ordinary_checks_have_separate_scopes(self):
        for body, expected in [('V[u][v]', 'ok'), ('V[v][u]', 'miss'),
                               ('V[u][u]', 'miss'), ('V[a][a]', 'ok')]:
            cache = self.cache()
            cache.saturated_search = True
            cache.replay_lines = {'4': self.proposal(body)}
            row = self.rows(cache, seconds=0)[3]
            self.assertEqual(row['status'], expected)
            self.assertEqual(bool(row.get('checkedSteps')), expected == 'ok')

        cache = self.cache()
        cache.structure_replay = {'4': self.proposal('V[u][u]')}
        row = self.rows(cache, seconds=0)[3]
        self.assertEqual(row['status'], 'ok')
        self.assertFalse(row['standard'])
        written = self.lines[:3] + ['Conclude by @3 with (u,v,w) ↦ (V(u,u)): V(a,a)', 'QED']
        row = self.rows(self.cache(), written)[3]
        self.assertEqual(row['status'], 'ok')
        self.assertFalse(row['standard'])

    def test_pruning_survives_nested_engine_policies_and_restores_hooks(self):
        ada, editor = self.ada, self.editor
        before = ada._instantiate_inference
        fixed = {'a', 'd', 'V[][]', 'T[][][]'}

        def instantiate(value):
            return ada._instantiate_inference(ada.exp(self.rule), (value,), fixed, set(fixed))

        with editor._proposal_scope(editor._search_policy(self.cache())):
            self.assertFalse(ada.uniform_search_active())
            with self.saturation.scope():
                self.assertTrue(ada.uniform_search_active())
                for value in [('V[][]', [2, 1]), ('V[][]', [2, 2]),
                              ada.abstract(('u', 'v', 'w'), 'T[v][u][u]')]:
                    with self.assertRaises(editor._NonUniform):
                        instantiate(value)
                self.assertTrue(instantiate(('V[][]', [1, 3])))
            self.assertFalse(ada.uniform_search_active())
            with self.assertRaises(editor._NonUniform):
                instantiate(('V[][]', [2, 1]))
        self.assertIs(ada._instantiate_inference, before)
        self.assertTrue(instantiate(('V[][]', [2, 1])))

    def test_standard_only_allows_a_nonuniform_direct_citation(self):
        lines = ['Theory R', 'Formulators T(), c', 'Axiom For any X(), if X(c) then T(X())',
                 'Theorem For any X(), if X(c) then T(X())', 'Prove @4']
        row = self.rows(self.cache(), lines)[-1]
        self.assertEqual(row['status'], 'ok')
        self.assertTrue(row['standard'])
        self.assertTrue(row['uniformity'])


if __name__ == '__main__':
    main()
