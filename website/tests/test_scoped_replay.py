"""Run with python3 -B tests/test_scoped_replay.py against the built editor."""
from copy import deepcopy
from unittest import TestCase, main

from search_separation import ROOT, runtime


class ScopedReplay(TestCase):
    @classmethod
    def setUpClass(cls):
        worker = runtime((ROOT / 'public/editor/index.html').read_text(encoding='utf-8'), kernel='61')
        cls.engine = worker.__enter__()
        cls.addClassCleanup(worker.__exit__, None, None, None)

    def setUp(self):
        self.ada = self.engine.ada
        self.ada.notebook(printing=False, mode='console')

    def proof(self, public, local):
        theory = self.ada.argument(theme='theory')
        if public:
            theory.assume(*public)
        proof = self.ada.argument(theory, theme='fitch')
        if local:
            proof.assume(*local)
        return proof

    def test_principles_disjunction_in_isolation(self):
        # The stored application came from a longer manuscript. The earlier
        # proofs that consumed the original private spellings are absent.
        lines = [
            'Theory: Principles',
            'Theorem For any x, y, z, X(), Y(), Z() if (X(x) implies Z(z)), '
            '(Y(y) implies Z(z)) then ((X(x) or Y(y)) implies Z(z))',
            'Proof !checking @17\ufe02',
            'Assume x, y, z, X(), Y(), Z(), (X(x) implies Z(z)), (Y(y) implies Z(z))',
            'Assume X(x) ∨ Y(y)', 'Prove Z(z)', 'QED', 'Proof of @17 by @18',
        ]
        numbers = ['1', '17', '18', '18.1', '18.2', '18.3', '18.4', '18.0']
        cache = self.engine.DocumentCache()
        cache.strict_insertion = True
        cache.search_lines = set()
        cache.structure_replay = {'18.3': [[
            'apply', '[R₀[]][u₀][[X[x₁]]:[R₀[u₀]]][[Y[y₁]]:[R₀[u₀]]]:[R₀[u₀]]',
            ['Z[z₁]', 'x₁'], [],
        ]]}
        rows = self.engine.run_document(lines, numbers, seconds=0, cache=cache)['rows']
        self.assertEqual([(n, r.get('message')) for n, r in zip(numbers, rows)
                          if r['status'] != 'ok' or r.get('pending') or r.get('provisional')
                          or r.get('dependencies')], [])
        self.assertEqual(rows[1]['provedBy'], '@18')
        self.assertEqual(rows[5]['value'], '[Z[z]]')

    def test_enclosing_scope_and_arity(self):
        outer = self.proof([], ['x', 'P[]', 'P[x]'])
        child = self.ada.argument(outer, theme='fitch')
        recipe = [['restate', '[P₁[x₁]]']]
        original = deepcopy(recipe)
        goal = self.ada.exp('[P[x]]')
        adjusted = self.engine._scoped_replay(child, goal, recipe)
        self.assertEqual(adjusted, [['restate', str(goal)]])
        self.assertEqual(recipe, original)
        self.assertEqual(child._steps, [])
        self.assertTrue(self.engine._reuse_proof(child, goal, adjusted))

    def test_refuse_ambiguous_or_capturing_changes(self):
        goal = self.ada.exp('[P[x]]')
        recipe = [['restate', '[P[x₁]]']]
        for public, local in [(['P[]', 'x'], []), (['P[]', 'x₁'], ['x']), (['P[]'], ['x', 'x₂'])]:
            with self.subTest(public=public, local=local):
                self.assertIsNone(self.engine._scoped_replay(self.proof(public, local), goal, recipe))
        proof = self.proof(['P[]'], ['x'])
        for unsafe in [
            [['restate', '[P[x]]'], *recipe], [['restate', '[P[x₂]]'], *recipe],
            [['restate', '[P[x₁[]]]']], [['restate', '[P[x₀]]']],
            [['restate', '[[x₁]:[P[x₁]]]'], *recipe],
            [['apply', '[Q[x₁]]:[P[x₁]]', [], []]],
            [['argument', [['assume', '[P[x₁]]']], None]], [['unknown', 'x₁']],
        ]:
            with self.subTest(recipe=unsafe):
                self.assertIsNone(self.engine._scoped_replay(proof, goal, unsafe))

    def test_adjusted_name_never_supplies_missing_evidence(self):
        proof = self.proof(['P[]'], ['x'])
        before = list(proof._steps)
        with self.assertRaises(ValueError):
            self.engine._saved_derivation(proof, self.ada.exp('[P[x]]'), [['restate', '[P[x₁]]']], None)
        self.assertEqual(proof._steps, before)


if __name__ == '__main__':
    main()
