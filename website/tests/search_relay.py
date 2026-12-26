"""Schematic tests for discharging premises, sibling goals and partial witnesses."""
from contextlib import ExitStack
import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


def equation(x, y):
    return f"[F[]][F[{x}]]:[F[{y}]]"


class RelayProofs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(html))
        cls.search = importlib.import_module("ada_search")

    def attempt(self, tokens, laws, goal, expected):
        ada = self.editor.ada
        for names in ({}, {"P": "Leaf", "Q": "Later", "U": "Host", "R": "Guest", "x": "point"}):
            with self.subTest(renaming=names):
                ada.notebook(printing=False, mode="console")
                rename = str.maketrans(names)
                theory = ada.argument(name="Example", theme="theory", dialect="original")
                for token in tokens.split():
                    theory.assume(token.translate(rename))
                for law in laws:
                    theory.assume(ada.exp(law.translate(rename)))
                proof = ada.argument(theory, theme="fitch", dialect="original")
                request = ada.exp(goal.translate(rename))
                context = self.search._AnonymousScope(proof, request)
                found = self.search._relay_proposals(context.trial, context.request, monotonic() + 2)
                self.assertFalse(proof._steps)
                if expected is None:
                    self.assertFalse(found)
                    continue
                self.assertTrue(found)
                label, recipe = found[0]
                self.assertEqual(label, expected)
                self.assertTrue(self.editor._reuse_proof(context.trial, context.request, recipe))
                self.assertTrue(self.editor._reuse_proof(proof, request, context.translate(recipe)))

    def test_earlier_equation_is_available_to_congruence(self):
        laws = (
            "[[x][H[x]][[P[x]]:[Q[x]]]:[" + equation("U[x]", "V[x]") + "]]",
            "[[x][P[x]]:[Q[x]]]",
        )
        tokens = "H[] P[] Q[] U[] V[] W[]"
        goal = "[[a][H[a]]:[" + equation("U[a]", "V[a]") + "][" + equation("W[U[a]]", "W[V[a]]") + "]]"
        self.attempt(tokens, laws, goal, "Sequential discharge")
        self.attempt(tokens, laws[:1], goal, None)

    def test_missing_premise_requires_a_local_proof(self):
        laws = (
            "[[x][H[x]][[P[x]]:[Q[x]]]:[R[x]]]",
            "[[x][P[x]]:[Q[x]]]",
            "[[x][R[x]]:[T[x]]]",
        )
        tokens = "H[] P[] Q[] R[] T[]"
        goal = "[[a][H[a]]:[T[a]]]"
        self.attempt(tokens, laws, goal, "Premise completion")
        self.attempt(tokens, laws[1:], goal, None)

    def test_partial_witness_match_must_meet_every_condition(self):
        tokens = "P[] Q[] R[] S[] U[]"
        laws = ("[[x][P[x]]:[R[x]]]", "[[x][Q[x]]:[S[U[x]]]]")
        tail = ":[z][R[z]][S[U[z]]]]"
        self.attempt(tokens, laws, "[[a][P[a]][Q[a]]" + tail, "Witness refinement")
        self.attempt(tokens, laws, "[[a][b][P[a]][Q[b]]" + tail, None)


if __name__ == "__main__":
    unittest.main()
