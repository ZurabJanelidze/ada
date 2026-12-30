"""Synthetic predicate instantiations. Run with python3 -B tests/search_constants.py."""
from contextlib import ExitStack
import importlib
import unittest

from search_separation import ROOT, runtime


CONSTANT = "Constant Predicate Instantiation"
GIVEN = "[[w]:[A[w]]]"
WANTED = "[:[z][B[z]]]"
UNARY = f"[[x][F[]]{GIVEN}:[F[x]]]"
BINARY = f"[[x][y][F[][]]{GIVEN}:[F[x][y]]]"


def labels(tree):
    for node in tree:
        yield node["strategy"]
        yield from labels(node["children"])


def contains_path(tree, path):
    if not path:
        return True
    return any(contains_path(node["children"], path[1:] if node["strategy"] == path[0] else path)
               for node in tree)


def abstractions(proof):
    for step in proof:
        if step[0] == "argument":
            yield from abstractions(step[1])
        elif step[0] == "apply":
            yield from (arg for arg in step[2] if isinstance(arg, dict))


class ConstantPredicates(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(html))
        cls.search = importlib.import_module("ada_search")

    def attempt(self, premises, goal=WANTED, rename=None, expected=True):
        ada = self.editor.ada
        ada.notebook(printing=False, mode="console")
        theory = ada.argument(name="Example", theme="theory", dialect="original")
        names = str.maketrans(rename or {})
        raw = f"[{premises}:{goal}]"
        for letter in "ABC":
            if letter in raw:
                theory.assume(letter.translate(names) + "[]")
        branch = ada.argument(theory, theme="fitch", dialect="original")
        request = ada.exp(raw.translate(names))
        row = {}
        proof = self.search.propose(branch._branch(), request, (), row, 1, similar=False,
                                    pattern=None, max_depth=14, max_attempts=4096)
        if not expected:
            self.assertFalse(proof)
            self.assertNotIn("economy", row)
            return
        self.assertTrue(proof)
        self.assertTrue(self.editor._reuse_proof(branch, request, proof))
        return proof, row["economy"]

    def test_closed_target_and_renaming(self):
        # The goal contains no free individual that could fill the input of F.
        for names in (None, {"A": "Blue", "B": "Red", "x": "arg", "F": "Map",
                             "w": "first", "z": "p0"}):
            with self.subTest(names=names):
                proof, score = self.attempt(GIVEN + UNARY, rename=names)
                self.assertEqual(score["selected_count"], 1)
                self.assertIn(CONSTANT, labels(score["strategy_tree"]))
                instance, = abstractions(proof)
                self.assertEqual(len(instance["parameters"]), 1)
                self.assertTrue(set(instance["parameters"]).isdisjoint(
                    self.editor.ada.reservedTokens(instance["body"])))

    def test_binary_slots(self):
        proof, score = self.attempt(GIVEN + BINARY)
        self.assertIn(CONSTANT, labels(score["strategy_tree"]))
        instance, = abstractions(proof)
        self.assertEqual(len(set(instance["parameters"])), 2)
        self.assertTrue(set(instance["parameters"]).isdisjoint(
            self.editor.ada.reservedTokens(instance["body"])))

    def test_constant_still_needs_rule_and_all_premises(self):
        for premises in (GIVEN, UNARY, BINARY, GIVEN.replace("A", "C") + UNARY):
            with self.subTest(premises=premises):
                self.attempt(premises, expected=False)

    def test_witness_inside_a_required_premise(self):
        # The supplied schema requires a subordinate proof turning C(q)
        # into an existence assertion. Its local witness must stay in scope.
        rule = "[[x][F[]][[q][C[q]]:[:[w][C[w]]]]:[F[x]]]"
        _, score = self.attempt(rule)
        methods = set(labels(score["strategy_tree"]))
        self.assertTrue({CONSTANT, "Witness selection", "Equality substitution"} <= methods)
        self.assertNotIn("Context-Sensitive Goal Revisiting", methods)

    def test_revisit_with_a_witness_on_the_successful_path(self):
        # With F constantly equal to the goal, a premise asks for that
        # same goal under B(q). Replacing B(q) with C(q) removes its witness.
        rule = f"[[x][F[]]{GIVEN}[[q][B[q]]:[F[x]]]:[F[x]]]"
        _, score = self.attempt(GIVEN + rule)
        path = [CONSTANT, "Context-Sensitive Goal Revisiting", "Witness selection",
                "Equality substitution"]
        self.assertTrue(contains_path(score["strategy_tree"], path), score["strategy_tree"])
        self.attempt(GIVEN + rule.replace("B", "C"), expected=False)

    def test_ordinary_application_has_no_constant_credit(self):
        proof, score = self.attempt("[x][A[x]][[A[x]]:[B[x]]]", goal="[B[x]]")
        self.assertFalse(list(abstractions(proof)))
        self.assertNotIn(CONSTANT, labels(score.get("strategy_tree", [])))


if __name__ == "__main__":
    unittest.main()
