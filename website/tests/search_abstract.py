"""Independent checks of higher-order conclusions and reused fresh outputs."""
from contextlib import ExitStack
import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


class AbstractConclusions(unittest.TestCase):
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
                found = self.search._abstract_proposals(context.trial, context.request, monotonic() + 2)
                self.assertFalse(proof._steps)
                if expected is None:
                    self.assertFalse(found)
                    continue
                self.assertTrue(found)
                label, recipe = found[0]
                self.assertEqual(label, expected)
                self.assertTrue(self.editor._reuse_proof(context.trial, context.request, recipe))
                self.assertTrue(self.editor._reuse_proof(proof, request, context.translate(recipe)))


    def test_infer_template_below_local_binders(self):
        tokens = "P[] Q[] R[] S[][][] U[][] V[] K[]"
        laws = (
            "[[a][x][K[a]][P[x]]:[Q[U[a][V[x]]]]]",
            "[[F[]][[x][P[x]]:[Q[F[x]]]]:[w][R[w]][[x][P[x]]:[S[w][x][F[x]]]]]",
        )
        goal = "[[a][K[a]]:[w][R[w]][[x][P[x]]:[S[w][x][U[a][V[x]]]]]]"
        self.attempt(tokens, laws, goal, "Conclusion abstraction")
        self.attempt(tokens, laws[1:], goal, None)

    def test_output_cannot_be_captured_in_an_input_template(self):
        tokens = "P[] Q[] R[] S[][][] U[][] V[] K[]"
        laws = (
            "[[z][x][P[x]]:[Q[U[z][V[x]]]]]",
            "[[F[]][[x][P[x]]:[Q[F[x]]]]:[w][R[w]][[x][P[x]]:[S[w][x][F[x]]]]]",
        )
        goal = "[[a][K[a]]:[w][R[w]][[x][P[x]]:[S[w][x][U[w][V[x]]]]]]"
        self.attempt(tokens, laws, goal, None)

    def test_remaining_conditions_use_the_original_witness(self):
        tokens = "P[] Q[] R[][] S[][]"
        laws = (
            "[[x][P[x]]:[w][R[x][w]][Q[w]]]",
            "[[x][y][R[x][y]][Q[y]]:[S[x][y]]]",
        )
        goal = "[[a][P[a]]:[w][R[a][w]][S[a][w]]]"
        self.attempt(tokens, laws, goal, "Witness continuation")
        self.attempt(tokens, laws[:1], goal, None)


if __name__ == "__main__":
    unittest.main()
