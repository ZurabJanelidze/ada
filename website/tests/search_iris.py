"""Compression, scope hygiene, independent replay and engine isolation for Iris v2."""
import importlib
import sys
from contextlib import ExitStack
from time import monotonic
from unittest import TestCase, main
from unittest.mock import patch

from benchmark_uniform_search import numbers
from search_separation import ROOT, runtime, source


class Iris(TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.html = (ROOT / 'public/editor/index.html').read_text()
        cls.e = stack.enter_context(runtime(cls.html))
        cls.ada = cls.e.ada
        stack.enter_context(patch.dict(sys.modules, {'ada_' + name: None for name in
                                                  ('jake', 'cole', 'anna', 'lisa', 'milo')}))
        cls.iris = importlib.import_module('ada_iris')

    def test_build(self):
        self.assertEqual(source(self.html, 'iris-source'), (ROOT / 'src/search/ada_iris.py').read_text())

    def test_roundtrip(self):
        m = self.iris
        # Each branch may have several hypotheses. The target must be
        # identical across branches and independent of those hypotheses.
        pins = frozenset(('P[]', 'Q[]', 'a', 'b'))
        def read(s):
            return m.net._net_read(self.ada.exp(s), pins)
        eq = '[H[]][H[a]]:[H[b]]'
        bottom = '[R[]][x]:[R[x]]'
        choice = '[R[]][x][[P[a]][Q[b]]:[R[x]]][[' + eq + ']:[R[x]]]:[R[x]]'
        values = [(eq, m.Tag.eq), (bottom, m.Tag.bottom),
                  ('[' + choice + ']:[' + bottom + ']', m.Tag.neg),
                  (choice, m.Tag.either), ('[u]:[Q[' + choice + ']]', None)]
        for s, op in values:
            with self.subTest(s=s):
                t = read(s)
                packed = m._pack(t)
                self.assertEqual(m.head(packed), op)
                self.assertEqual(read(m._text(packed)), t)
                self.assertNotIn('\0', m._text(packed))
        self.assertEqual(m._pack(read(eq)), m._pack(read(eq.replace('H', 'Y'))))
        self.assertEqual(len(m._pack(read(choice))[1]), 3)
        for s in ('[H[]][H[H[a]]]:[H[b]]', '[H[]][H[a]]:[Q[b]]',
                  choice.replace('Q[b]', 'Q[x]'), choice.replace(':[R[x]]', ':[P[a]]', 1),
                  '[u][R[]]:[R[u]]'):
            self.assertTrue(m.rule(m._pack(read(s))), s)

    def test_dag_roundtrip_hash_sharing_and_cache_separation(self):
        m = self.iris
        net = m.net
        pins = frozenset(('P[]', 'Q[]', 'a', 'b'))
        eq = '[H[]][H[a]]:[H[b]]'
        bottom = '[R[]][x]:[R[x]]'
        choice = '[R[]][x][[P[a]][Q[b]]:[R[x]]][[' + eq + ']:[R[x]]]:[R[x]]'
        pool = m._Arena()
        for raw, op in ((eq, m.Tag.eq), (bottom, m.Tag.bottom), (choice, m.Tag.either),
                        ('[' + choice + ']:[' + bottom + ']', m.Tag.neg)):
            x = self.ada.exp(raw)
            plain = net._net_read(x, pins)
            original = net._agenda_read(x, pins)
            token = net._node_pool.set(pool)
            try:
                with patch.object(net, '_tree_read', side_effect=AssertionError):
                    t = net._net_read(x, pins)
                    self.assertEqual(t.op, op)
                    self.assertIs(t, net._net_read(x, pins))
                    self.assertIs(t, net._net_read(self.ada.exp(raw.replace('H', 'Y')), pins))
                    self.assertEqual(plain, t)
                    self.assertEqual({t: 1}[plain], 1)
                    self.assertEqual(net._net_text(t), net._net_text(plain))
                    self.assertEqual(net._agenda_read(x, pins), original)
                    if op == m.Tag.eq:
                        self.assertIs(net._agenda_read(x, pins)[0], t)
                        self.assertEqual(net._net_sub(t, {'a': 'b'}).logical_sides(), ('b', 'b'))
                    if op == m.Tag.either:
                        self.assertEqual(tuple(map(len, t.logical_choices())), (2, 1))
            finally:
                net._node_pool.reset(token)
            self.assertIs(net._net_read(x, pins), plain)
            self.assertIs(type(plain), tuple)

    def test_exception_restores_default_node_pool(self):
        t = self.context('P[]', 'a')
        with patch.object(self.iris, '_compact', side_effect=RuntimeError):
            with self.assertRaises(RuntimeError):
                self.attempt(t, self.ada.exp('[P[a]]'))
        self.assertIsNone(self.iris.net._node_pool.get())

    def test_internal_tags_and_growth_bound(self):
        m = self.iris
        self.assertFalse(m._valid_inputs(('K[][]',), {'K[][]': m.Tag.eq}))
        self.assertFalse(m._valid_inputs(('K[]',), {'K[]': '\0internal[]'}))
        self.assertTrue(m._valid_inputs(('K[][]',), {'K[][]': 'T[][]'}))
        value = ('F' + '[]' * 64,) + ('a',) * 64
        with self.assertRaises(self.ada._SearchLimit):
            m.sub(value, {'a': value})

    def context(self, *items):
        self.ada.notebook(printing=False, mode='console')
        parent = self.ada.argument(name='Test', theme='theory', dialect='original')
        for item in items:
            parent.assume(item)
        return self.ada.argument(parent, theme='fitch', dialect='original')

    def attempt(self, trial, goal, budget=2):
        row = {}
        before = tuple(trial._available())
        plan = self.iris.propose(trial, goal, (), row, budget, similar=False, pattern=None,
                                 max_depth=16, max_attempts=32000)
        self.assertEqual(tuple(trial._available()), before)
        self.assertEqual(trial._steps, [])
        if plan:
            self.assertTrue(self.e._reuse_proof(trial._branch(), goal, plan))
            self.assertEqual(row['economy']['engineVersion'], 2)
        return plan

    def test_cache_contains_no_facts_or_later_results(self):
        law = '[x][P[x]]:[Q[x]]'
        for include in (True, False, True):
            t = self.context('P[]', 'Q[]', 'a', 'P[a]', *([law] if include else []))
            goal = self.ada.exp('[Q[a]]')
            if not include:
                t._parent.assume(law)
            with patch.object(self.iris.net, '_search_anonymous', side_effect=AssertionError):
                self.assertEqual(bool(self.attempt(t, goal)), include)

    def test_malformed_proposal_never_counts(self):
        t = self.context('P[]', 'a')
        goal = self.ada.exp('[P[a]]')
        with patch.object(self.iris._Planner, 'solve', return_value=()), \
                patch.object(self.iris.net, '_search_anonymous', side_effect=AssertionError) as legacy:
            self.assertFalse(self.attempt(t, goal))
            legacy.assert_not_called()

    def test_failure_keeps_time_for_other_passes(self):
        t = self.context('Z[]', 'a', 'P[]', 'P[a]', '[x][P[x]]:[Z[x]]')
        goal = self.ada.exp('[Z[a]]')
        with patch.object(self.iris, '_compact', side_effect=self.ada._SearchLimit), \
                patch.object(self.iris, '_agenda', wraps=self.iris._agenda) as agenda:
            self.assertTrue(self.attempt(t, goal))
            agenda.assert_called_once()
            self.assertIsNone(self.iris.net._node_pool.get())
        with self.assertRaises(self.ada._SearchLimit):
            self.iris._shortlist(t, goal, monotonic()-1)

    def test_guidance_only_reorders_visible_rules(self):
        law = self.ada.exp('[x][P[x]]:[Q[x]]')
        for available in (True, False):
            t = self.context('P[]', 'Q[]', 'a', 'P[a]', *([law] if available else []))
            goal = self.ada.exp('[Q[a]]')
            with patch.object(self.e, '_guided_compute', side_effect=AssertionError):
                row = {}
                plan = self.iris.propose(t, goal, (law,), row, 2, similar=False,
                                         pattern=None, max_depth=16, max_attempts=32000)
                self.assertEqual(bool(plan), available)
                if plan:
                    self.assertEqual(row['economy']['engineVersion'], 2)
                    self.assertTrue(self.e._reuse_proof(t._branch(), goal, plan))

    def test_deep_search_cannot_use_another_engine_or_tree_parser(self):
        m = self.iris
        t = self.context('Z[]', 'a', 'P[]', 'P[a]', '[x][P[x]]:[Z[x]]')
        with ExitStack() as stack:
            stack.enter_context(patch.object(m, '_compact', return_value=None))
            for name in ('propose', '_search_anonymous', '_tree_read', '_net_parse', '_plain_scope',
                         '_r_read', '_h_read', '_EquationTransfer', '_WithTheorems', '_LocalPlans'):
                stack.enter_context(patch.object(m.net, name, side_effect=AssertionError(name)))
            self.assertTrue(self.attempt(t, self.ada.exp('[Z[a]]')))

    def test_no_zero_budget_or_unsaturated_goals(self):
        t = self.context('P[]', 'Q[]', 'a', 'P[Q[]]')
        with patch.object(self.iris, '_compact') as compact:
            self.assertFalse(self.attempt(t, self.ada.exp('[P[Q[]]]')))
            self.assertFalse(self.attempt(t, self.ada.exp('[P[a]]'), 0))
            compact.assert_not_called()

    def test_grouped_alternatives_do_not_share_assumptions(self):
        trial = self.context('X[]', 'Y[]', 'Z[]', 'T[]')
        source = ('[[a][[R[]][u][[X[a]][Y[a]]:[R[u]]][[Z[a]]:[R[u]]]:[R[u]]]'
                  '[[X[a]][Y[a]]:[T[a]]][[Z[a]]:[T[a]]]:[T[a]]]')
        with patch.object(self.iris.net, '_search_anonymous', side_effect=AssertionError):
            self.assertTrue(self.attempt(trial, self.ada.exp(source)))
            self.assertFalse(self.attempt(trial, self.ada.exp(source.replace('[[Z[a]]:[T[a]]]', ''))))

    def test_text_replay_all_kernels(self):
        claims = (
            ('For any x, y, if x = y then y = x', 1),
            ('For any a, b, c, if a = b, b = c then a = c', 1),
            ('For any a, b, x, P(), if (a = x or b = x), P(a), P(b) then P(x)', 3),
            ('For any P(), Q(), a, if P(a) or Q(a) then Q(a) or P(a)', 1),
            ('For any P(), a, if P(a), ¬(P(a)) then contradiction', 1),
        )
        for ver in ('53', '54', '55'):
            html = self.html
            if ver != '53':
                html = html.replace(source(html, 'ada-source'), source(html, 'ada-source-v' + ver), 1)
            with runtime(html) as e:
                self.assertEqual(str(getattr(e.ada, '__version__', '53')), ver)

                def run(lines, budget):
                    e.ada.notebook(printing=False, mode='console')
                    cache = e.DocumentCache()
                    cache.search_engine = 'iris'
                    cache.uniform_search = cache.strict_insertion = True
                    return e.run_document(lines, list(numbers(lines)), seconds=budget, cache=cache)['rows']

                for text, cost in claims:
                    with self.subTest(ver=ver, text=text):
                        prefix = ['Theory Compression', 'Theorem ' + text]
                        row = run(prefix + ['Prove @2'], 2)[-1]
                        self.assertEqual(row['status'], 'ok', row.get('message'))
                        score = row['economy']
                        self.assertEqual((score['engine'], score['strategy'], score['selected_count']),
                                         ('iris', 'Compressed logical expressions', cost))
                        with patch.object(e, '_search_goal', side_effect=AssertionError('search during verification')):
                            checked = run(prefix + row['sourceSteps'], 0)
                        self.assertTrue(all(r['status'] == 'ok' and not r.get('pending')
                                            and not r.get('provisional') for r in checked))


if __name__ == '__main__':
    main()
