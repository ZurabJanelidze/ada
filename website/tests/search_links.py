"""Independent replay tests for chains of witness-producing rules."""

from contextlib import ExitStack
import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


class LinkedWitnesses(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(html))
        cls.search = importlib.import_module("ada_search")

    def attempt(self, tokens, laws, goal, rename=None, expected=True):
        ada = self.editor.ada
        ada.notebook(printing=False, mode="console")
        names = str.maketrans(rename or {})
        theory = ada.argument(name="Example", theme="theory", dialect="original")
        for token in tokens.split():
            theory.assume(token.translate(names))
        for law in laws:
            theory.assume(ada.exp(law.translate(names)))
        proof = ada.argument(theory, theme="fitch", dialect="original")
        request = ada.exp(goal.translate(names))
        context = self.search._AnonymousScope(proof, request)
        found = self.search._linked_proposals(context.trial, context.request, monotonic() + 2)
        self.assertFalse(proof._steps)
        if not expected:
            self.assertFalse(found)
            return
        self.assertEqual(len(found), 1)
        label, recipe = found[0]
        self.assertEqual(label, "Linked witness search")
        self.assertTrue(self.editor._reuse_proof(context.trial, context.request, recipe))
        restored = context.translate(recipe)
        self.assertTrue(self.editor._reuse_proof(proof, request, restored))
        return self.search.cost(restored)

    def test_second_rule_uses_the_first_output(self):
        laws = (
            "[[x][P[x]]:[y][Q[x][y]][R[y]]]",
            "[[y][R[y]]:[z][S[y][z]]]",
            "[[x][y][z][Q[x][y]][S[y][z]]:[T[x]]]",
        )
        for rename in (None, {"P": "Test", "Q": "First", "R": "Middle", "S": "Second", "T": "Final"}):
            with self.subTest(rename=rename):
                cost = self.attempt("P[] Q[][] R[] S[][] T[]", laws, "[[a][P[a]]:[T[a]]]", rename)
                self.assertEqual(cost, (3, 3))

    def test_same_rule_can_run_again_at_a_fresh_input(self):
        laws = (
            "[[x][P[x]]:[y][Q[x][y]][P[y]]]",
            "[[x][y][z][Q[x][y]][Q[y][z]]:[T[x]]]",
        )
        self.assertEqual(self.attempt("P[] Q[][] T[]", laws, "[[a][P[a]]:[T[a]]]"), (3, 3))

    def test_unrelated_outputs_cannot_be_identified(self):
        laws = (
            "[[x][P[x]]:[y][Q[x][y]]]",
            "[[x][P[x]]:[z][R[z]]]",
            "[[x][y][Q[x][y]][R[y]]:[T[x]]]",
        )
        self.attempt("P[] Q[][] R[] T[]", laws, "[[a][P[a]]:[T[a]]]", expected=False)

    def test_no_leak_into_a_sibling_subproof(self):
        laws = (
            "[[x][P[x]]:[y][Q[x][y]]]",
            "[[x][y][Q[x][y]]:[T[x]]]",
        )
        goal = "[[a]:[[P[a]]:[T[a]]][[R[a]]:[T[a]]]]"
        self.attempt("P[] Q[][] R[] T[]", laws, goal, expected=False)


if __name__ == "__main__":
    unittest.main()
