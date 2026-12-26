"""Synthetic joint matching and arity tests. Run with python3 -B tests/search_joint.py."""
from contextlib import ExitStack
import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


class JointApplications(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        page = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(page))
        cls.search = importlib.import_module("ada_search")

    def attempt(self, rule, goal, expected, rename=None):
        # Isolate this proposal from competing tactics and check both the
        # anonymous derivation and its translation in the original scope.
        ada = self.editor.ada
        names = str.maketrans(rename or {})
        ada.notebook(printing=False, mode="console")
        theory = ada.argument(name="Synthetic", theme="theory", dialect="original")
        for token in ("P[]", "Q[]", "K[][]", "R[][]", "S[]", "A[]"):
            theory.assume(token.translate(names))
        theory.assume(ada.exp(rule.translate(names)))
        proof = ada.argument(theory, theme="fitch", dialect="original")
        target = ada.exp(goal.translate(names))
        context = self.search._AnonymousScope(proof, target)
        candidates = self.search._joint_proposals(context.trial, context.request, monotonic() + 2)
        self.assertFalse(proof._steps)
        if not expected:
            self.assertFalse(candidates)
            return
        self.assertEqual(len(candidates), 1)
        method, recipe = candidates[0]
        self.assertEqual(method, expected)
        self.assertTrue(self.editor._reuse_proof(context.trial, context.request, recipe))
        self.assertTrue(self.editor._reuse_proof(proof, target, context.translate(recipe)))
        return self.search.cost(recipe)

    def test_lifting_accepts_different_inner_arities_and_renaming(self):
        rule = "[[v][P[v]]:[Q[v]]]"
        for slots in ("[]", "[][]"):
            for names in (None, {"P": "Left", "Q": "Right", "K": "Joiner", "F": "Moving"}):
                with self.subTest(slots=slots, names=names):
                    term = f"K[x][F{slots}]"
                    goal = f"[[x][F{slots}][P[{term}]]:[Q[{term}]]]"
                    self.assertEqual(self.attempt(rule, goal, "Parameter lifting", names), (2, 3))

    def test_lifting_cannot_supply_a_missing_condition(self):
        for condition in ("", "[P[x]]", "[P[K[x][G[]]]]"):
            with self.subTest(condition=condition):
                self.attempt("[[v][P[v]]:[Q[v]]]", f"[[x][F[]][G[]]{condition}:[Q[K[x][F[]]]]]", None)

    def test_ordinary_input_needs_no_lift(self):
        self.assertEqual(self.attempt("[[v][P[v]]:[Q[v]]]", "[[x][P[x]]:[Q[x]]]",
                                      "Joint specialisation"), (1, 1))

    def test_joint_outputs_and_unmentioned_input(self):
        # The second goal fixes F, the first fixes x, and only R fixes y.
        rule = "[[x][y][F[]][R[x][y]][S[y]]:[P[x]][[t][F[t]]:[R[t][x]]]]"
        tail = ":[P[a]][[w][A[w]]:[R[w][a]]]]"
        self.assertEqual(self.attempt(rule, "[[a][b][R[a][b]][S[b]]" + tail,
                                      "Joint specialisation"), (1, 1))
        for facts in ("[R[a][b]]", "[S[b]]", "[R[a][b]][S[a]]"):
            with self.subTest(facts=facts):
                self.attempt(rule, "[[a][b]" + facts + tail, None)


if __name__ == "__main__":
    unittest.main()
