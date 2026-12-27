"""Exercise replacement bounds in the editor's search and replay paths."""
from contextlib import ExitStack
import importlib
from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime


class BadgeSearch(TestCase):
    engines = ('leo', 'anna', 'cole', 'lisa', 'jake', 'iris', 'tess')
    rule = '[F[][][]]:[F[a][a][d]]'

    @classmethod
    def setUpClass(cls):
        cls.html = (ROOT / 'public/editor/index.html').read_text(encoding='utf-8')
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime(cls.html, kernel='60'))

    def lines(self, rule=None, goal='V(a,a)'):
        return ['Argument R', 'Formulators a, V(,), W(,,), d', 'Assume ' + (rule or self.rule),
                'Compute ' + goal, 'QED']

    def proposal(self, body):
        value = dict(parameters=['u', 'v', 'w'], body=body)
        return [['argument', [['apply', self.rule, [value], []]], None]]

    def cache(self, editor=None):
        cache = (editor or self.editor).DocumentCache()
        cache.uniform_search = False
        cache.strict_insertion = True
        return cache

    def row(self, cache, lines=None, seconds=0, editor=None):
        editor = editor or self.editor
        editor.ada.notebook(printing=False, mode='console')
        lines = lines or self.lines()
        numbers = [str(i + 1) for i in range(len(lines))]
        return editor.run_document(lines, numbers, cache=cache, seconds=seconds)['rows'][3]

    def test_replay_checks_the_maps_even_when_the_result_is_identical(self):
        for body, grade in [('V[a][a]', (0, 0)), ('V[u][a]', (1, 1)), ('V[u][v]', (2, 1)),
                            ('V[v][u]', (2, 2)), ('V[u][u]', (2, 3))]:
            for bound, injection in [(0, 0), (1, None), (2, 0), (2, 1), (None, 2), (2, None)]:
                with self.subTest(body=body, bound=bound, injection=injection):
                    cache = self.cache()
                    cache.badge_bound, cache.badge_injection = bound, injection
                    cache.saturated_search = bound is not None
                    cache.replay_lines = {'4': self.proposal(body)}
                    row = self.row(cache)
                    allow = ((bound is None or grade[0] <= bound) and
                             (injection is None or grade[1] <= injection))
                    self.assertEqual(row['status'], 'ok' if allow else 'miss')
                    self.assertEqual(bool(row.get('checkedSteps')), allow)
                    if allow:
                        self.assertEqual(row['replacementGrade'], grade)

    def test_full_identity_positional_duplication_and_unused_rewrites(self):
        for rule, value, goal, grade in [
                (self.rule, 'W[][][]', 'W(a,a,d)', (3, 0)),
                ('[F[]]:[F[a]]', 'V[][]', 'V(a,a)', (2, 3)),
                ('[F[][][]]:[V[a][a]]', dict(parameters=['u', 'v', 'w'], body='V[v][u]'),
                 'V(a,a)', (2, 2))]:
            for bound, injection in [(3, 0), (3, 2), (2, None), (1, None)]:
                with self.subTest(rule=rule, bound=bound, injection=injection):
                    cache = self.cache()
                    cache.badge_bound, cache.badge_injection = bound, injection
                    cache.replay_lines = {'4': [['rewrite', [['apply', rule, [value], [], []]], []]]}
                    row = self.row(cache, self.lines(rule, goal))
                    allow = grade[0] <= bound and (injection is None or grade[1] <= injection)
                    self.assertEqual(row['status'], 'ok' if allow else 'miss')
                    if allow:
                        self.assertEqual(row['replacementGrade'], grade)

    def test_cache_rechecks_new_minimum_for_each_engine(self):
        for engine in self.engines:
            module = importlib.import_module('ada_' + ('search' if engine == 'leo' else engine))
            cache = self.cache()
            cache.search_engine = engine
            with patch.object(module, 'propose', return_value=self.proposal('V[v][u]')) as propose:
                for bound, injection, expected in [(2, 2, 'ok'), (2, 1, 'miss'), (2, 2, 'ok'),
                                                   (1, 2, 'miss'), (None, 2, 'ok')]:
                    with self.subTest(engine=engine, bound=bound, injection=injection):
                        cache.badge_bound, cache.badge_injection = bound, injection
                        self.assertEqual(self.row(cache, seconds=.5)['status'], expected)
                self.assertEqual(propose.call_count, 5)
                self.assertIsNone(self.editor.ada.search_badge)
                self.assertIs(self.editor.ada.argument._record, self.editor._normal_record)

    def test_zero_budget_replay_rechecks_saturation_and_independent_map_limits(self):
        # The result P(a) contains no use of F. Only the replacement can
        # distinguish the extra empty slot from an actual passed argument.
        rule = '[F[]]:[P[a]]'
        lines = ['Argument R', 'Formulators a, P(), R(,)', 'Assume ' + rule, 'Compute P(a)', 'QED']
        for body, grade, saturated in [('R[t][]', (1, 0), False), ('R[t][t]', (2, 3), True)]:
            cache = self.cache()
            cache.search_lines = set()
            value = dict(parameters=['t'], body=body)
            part = ['apply', rule, [value], [], []]
            cache.replay_lines = {'4': [['argument', [['rewrite', [part], []]], None]]}
            for saturation, bound, injection in [(False, None, None), (True, 2, None),
                                                  (True, 1, None), (False, None, 0),
                                                  (False, None, None)]:
                with self.subTest(body=body, saturation=saturation, bound=bound, injection=injection):
                    cache.saturated_search = saturation
                    cache.badge_bound, cache.badge_injection = bound, injection
                    row = self.row(cache, lines)
                    allow = ((not saturation or saturated) and
                             (bound is None or grade[0] <= bound) and
                             (injection is None or grade[1] <= injection))
                    self.assertEqual(row['status'], 'ok' if allow else 'miss')
                    if allow:
                        self.assertEqual(row['replacementGrade'], grade)
                        self.assertEqual(bool(row.get('saturation')), not saturated)

    def test_a_rejected_goal_never_returns_unchecked_steps(self):
        cache = self.cache()
        cache.saturated_search = True
        cache.replay_lines = {'4': [['restate', '[T[P[]]]']]}
        lines = ['Argument R', 'Formulators T(), P()', 'Assume T(P())', 'Compute T(P())', 'QED']
        row = self.row(cache, lines)
        self.assertEqual(row['status'], 'miss')
        self.assertNotIn('checkedSteps', row)

    def test_search_agrees_with_v60_badge_for_explicit_replacement_statements(self):
        editor = self.editor
        for body, badge in [('R[t][]', 'I0'), ('R[t][t]', 'S2'), ('R[t][a]', 'S1I0')]:
            for saturated in (False, True):
                with self.subTest(body=body, saturated=saturated):
                    editor.ada.notebook(printing=False, mode='console')
                    proof = editor.ada.argument(auto_declare=False)
                    proof.assume('a', 'P[]', 'R[][]')
                    rule = proof.assume('[F[]]:[P[a]]')
                    cache = self.cache()
                    cache.saturated_search = saturated
                    cache.badge_bound = 2
                    with editor._proposal_scope(editor._search_policy(cache)):
                        if saturated and not badge.startswith('S'):
                            with self.assertRaises(editor._NonUniform):
                                proof.deduce(rule, '[t][F[t]]%[' + body + ']')
                            continue
                        proof.deduce(rule, '[t][F[t]]%[' + body + ']')
                    self.assertEqual(proof.replacementBadge(), badge)

    def test_engines_can_find_a_longer_route_with_empty_maps(self):
        lines = ['Theory R', 'Formulators a, b, P(), Q()',
                 'Theorem [[F[]][F[a]]:[F[b]]][[P[a]]:[Q[a]]][[Q[a]]:[P[b]]][P[a]]:[P[b]]',
                 'Prove @3']
        for engine in self.engines:
            with self.subTest(engine=engine):
                cache = self.cache()
                cache.search_engine = engine
                cache.saturated_search = True
                cache.badge_bound = cache.badge_injection = 0
                row = self.row(cache, lines, seconds=1)
                self.assertEqual(row['status'], 'ok', row.get('message'))
                self.assertEqual(row['replacementGrade'], (0, 0))
                self.assertFalse(row.get('saturation'))

    def test_standard_stays_stricter_than_injection_and_written_proofs_are_unaffected(self):
        for version in ('53', '54', '55', '57', '58', '59', '60'):
            with self.subTest(version=version), runtime(self.html, kernel=version) as editor:
                recipe = {'4': self.proposal('V[v][u]')}
                cache = self.cache(editor)
                cache.badge_injection = 1
                cache.replay_lines = recipe
                self.assertEqual(self.row(cache, editor=editor)['status'], 'miss')
                cache = self.cache(editor)
                cache.badge_injection = 2
                cache.standard_search = True
                cache.replay_lines = recipe
                expected = 'miss' if version >= '57' else 'ok'
                self.assertEqual(self.row(cache, editor=editor)['status'], expected)
                cache = self.cache(editor)
                cache.badge_bound = cache.badge_injection = 0
                cache.structure_replay = recipe
                row = self.row(cache, editor=editor)
                self.assertEqual(row['status'], 'ok')
                self.assertEqual(row['replacementGrade'], (2, 2))


if __name__ == '__main__':
    main()
