"""Order-theoretic search and independent replay in the built editor.

Run from ADA_Website with python3 -B tests/posets_search.py.
"""
from contextlib import ExitStack
import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


# Only the evidence required by the examples is in scope. TwoWay is a fresh
# definition, and the variables in the goals differ from the formal arguments.
TRANSPORT = "[P[]][Q[]][a][b][[F[]][F[P[a]]]:[F[Q[b]]]]:[[P[a]]:[Q[b]]][[Q[b]]:[P[a]]]"
UNPACK = "[[L][u][v][TwoWay[L][u][v]]:[Below[L][u][v]][Below[L][v][u]]]"
PACK = "[[L][u][v][Below[L][u][v]][Below[L][v][u]]:[TwoWay[L][u][v]]]"


def context(ada, *laws):
    ada.notebook(printing=False, mode="console")
    theory = ada.argument(name="Order", theme="theory", dialect="original")
    theory.assume("Edge[][][]")
    for token, body in (("Below[][][]", "Edge[p][x][y]"),
                        ("TwoWay[][][]", ":[Below[p][x][y]][Below[p][y][x]]")):
        definition = theory.introduce(token, ("p", "x", "y"), body)
        theory.learn_definition(definition, origin="theorem")
    for law in laws:
        theory.assume(law)
    return ada.argument(theory, theme="fitch", dialect="original")


class PosetsSearch(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(html))
        cls.search = importlib.import_module("ada_search")
        cls.ada = cls.editor.ada

    def prove(self, goal, *laws):
        request = self.ada.exp(goal)
        branch = context(self.ada, *laws)
        result = self.editor._search_goal(
            branch, request, (), {}, 3, "1.1", None, False, None, True
        )
        self.assertEqual(result, request)
        recipe = self.editor._proof_recipe(branch, 0)
        self.assertTrue(self.editor._reuse_proof(context(self.ada, *laws), request, recipe))
        return recipe

    def test_pack_and_unpack(self):
        for goal in (PACK, UNPACK):
            with self.subTest(goal=goal):
                self.prove(goal, TRANSPORT)

    def test_guarded_transitivity(self):
        transitivity = (
            "[P][Pos[P]]:[[x][y][z][Below[P][x][y]][Below[P][y][z]]:[Below[P][x][z]]]"
        )
        goal = "[[A][u][v][w][Pos[A]][Below[A][u][v]][Below[A][v][w]]:[Below[A][u][w]]]"
        self.prove(goal, "Pos[]", transitivity)
        for target, laws in (
            (goal, ("Pos[]",)),
            (goal.replace("[Pos[A]]", ""), ("Pos[]", transitivity)),
            (goal.replace("[Below[A][v][w]]", ""), ("Pos[]", transitivity)),
        ):
            with self.subTest(goal=target):
                self.assertFalse(self.search._guarded_closure(
                    context(self.ada, *laws), self.ada.exp(target), monotonic() + 2
                ))

    def test_pointwise_identity(self):
        # A small abstract order with the value equation oriented toward
        # the identity. Both arguments of Below must be transported.
        laws = (
            "Pos[]", "Mono[][][]", "Id[]", "Val[][]", "Dom[]", "M[][]",
            "[f][P][Pos[P]][[x][y][Below[P][x][y]]:"
            "[Below[P][Val[f][x]][Val[f][y]]]]:[Mono[f][P][P]]",
            "[P][x][y][Pos[P]][Below[P][x][y]]:[M[x][Dom[P]]][M[y][Dom[P]]]",
            "[A][x][M[x][A]]:[[F[]][F[x]]:[F[Val[Id[A]][x]]]]",
        )
        goal = self.ada.exp("[[L][Pos[L]]:[Mono[Id[Dom[L]]][L][L]]]")
        proposals = self.search._guarded_backward(context(self.ada, *laws), goal, monotonic() + 2)
        self.assertTrue(proposals)
        self.assertTrue(self.editor._reuse_proof(context(self.ada, *laws), goal, proposals[0][1]))
        self.assertFalse(self.search._guarded_backward(
            context(self.ada, *laws[:-1]), goal, monotonic() + 2
        ))

    def test_definitions_require_all_premises(self):
        for goal, laws in (
            (UNPACK, ()),
            (PACK.replace("[Below[L][v][u]]", ""), (TRANSPORT,)),
            ("[[L][u][v][Below[L][u][v]]:[Edge[L][v][u]]]", (TRANSPORT,)),
        ):
            with self.subTest(goal=goal):
                self.assertFalse(self.search._definition_proposals(
                    context(self.ada, *laws), self.ada.exp(goal), monotonic() + 2
                ))


if __name__ == "__main__":
    unittest.main(verbosity=2)
