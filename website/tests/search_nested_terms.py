"""Scoped terms in the equality and witness search strategies."""

from contextlib import ExitStack
import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


class NestedTerms(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime((ROOT / "public/editor/index.html").read_text()))
        cls.search = importlib.import_module("ada_search")

    def scope(self, tokens, laws, goal):
        ada = self.editor.ada
        ada.notebook(printing=False, mode="console")
        theory = ada.argument(name="Example", theme="theory", dialect="original")
        for token in tokens.split():
            theory.assume(token)
        for law in laws:
            theory.assume(ada.exp(law))
        proof = ada.argument(theory, theme="fitch", dialect="original")
        request = ada.exp(goal)
        return proof, request, self.search._AnonymousScope(proof, request)

    def test_bound_argument_with_no_premises(self):
        for propose in (self.search._links_proposals, self.search._pivot_domain_proposals):
            with self.subTest(strategy=propose.__name__):
                proof, _, ctx = self.scope("P[] Q[] F[]", [], "[P[F[[[x]:[Q[x]]]]]]")
                self.assertFalse(propose(ctx.trial, ctx.request, monotonic() + 2))
                self.assertFalse(proof._steps)

    def test_instantiate_conditional_only_with_known_guards(self):
        law = "[[R[]][K[R[]]]:[[R[c]]:[[A[]][z]:[A[z]]]]]"
        for laws, guard, expected in (([law], "[K[S[]]]", True), ([], "[K[S[]]]", False), ([law], "", False)):
            with self.subTest(laws=laws, guard=guard):
                goal = "[[S[]][x]" + guard + "[S[x]]:[[[F[]][F[x]]:[F[c]]]:[[A[]][z]:[A[z]]]]]"
                proof, request, ctx = self.scope("K[] c", laws, goal)
                found = self.search._equation_conflict_proposals(ctx.trial, ctx.request, monotonic() + 2)
                self.assertFalse(proof._steps)
                self.assertEqual(bool(found), expected)
                if expected:
                    self.assertTrue(self.editor._reuse_proof(proof, request, ctx.translate(found[0][1])))


if __name__ == "__main__":
    unittest.main()
