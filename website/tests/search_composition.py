"""Synthetic search composition tests. Run with python3 -B tests/search_composition.py."""
from contextlib import ExitStack
import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


def labels(tree):
    for event in tree:
        yield event["strategy"]
        yield from labels(event["children"])


class SearchComposition(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(html))
        cls.search = importlib.import_module("ada_search")

    def exercise(self, premises, goal, expected=True):
        ada = self.editor.ada
        ada.notebook(printing=False, mode="console")
        theory = ada.argument(name="Example", theme="theory", dialect="original")
        for symbol in ("P[][]", "Q[]", "A[]", "B[]", "C[]", "G[]"):
            theory.assume(symbol)
        branch = ada.argument(theory, theme="fitch", dialect="original")
        target = ada.exp(f"[{premises}:{goal}]")
        row = {}
        proof = self.search.propose(branch._branch(), target, (), row, 1, similar=False,
                                    pattern=None, max_depth=14, max_attempts=8192)
        self.assertEqual(bool(proof), expected)
        if proof:
            self.assertTrue(self.editor._reuse_proof(branch, target, proof))
            return row["economy"]

    def test_nested_rule_uses_both_parameters(self):
        # The outer input a occurs only in the evidence, never in the goal.
        rule = "[[x]:[[y][Q[x]]:[P[y][y]]]]"
        for names in ("[a][b]", "[b][a]"):
            score = self.exercise(names + "[Q[a]]" + rule, "[P[b][b]]")
            self.assertIn("Nested rule specialisation", labels(score["strategy_tree"]))
            self.assertEqual(score["selected_count"], 2)

    def test_nested_rule_respects_scope_and_guard(self):
        rule = "[[x]:[[y][Q[y]]:[P[x][y]]]]"
        for facts, expected in (("[Q[b]]", True), ("[Q[a]]", False), ("", False)):
            self.exercise("[a][b]" + facts + rule, "[P[a][b]]", expected)
        # The first subproof can use Q(b), the second obligation cannot.
        self.exercise("[a][b]" + rule, "[[Q[b]]:[P[a][b]]][P[a][b]]", False)

    def constant_trials(self, condition):
        ada = self.editor.ada
        solver = self.search._CombiningSearch(4096, monotonic() + 2)
        fixed = frozenset(("a", "b", "Q[]", "B[]"))
        pool = tuple(map(ada.exp, ("b", "a")))
        rule = ada.exp(f"[x][F[]][Q[{condition}]]:[F[x]]")
        goal = ada.exp(":[z][B[z]]")
        return [args[0] for args in solver.distinct_inputs(rule, goal, pool, fixed)]

    def test_different_outstanding_premises_survive_pruning(self):
        # Both instances output the same goal. Only Q(b) can be derived.
        self.assertTrue({"a", "b"} <= set(self.constant_trials("x")))
        self.exercise("[a][b][C[b]][[C[b]]:[Q[b]]][[x][F[]][Q[x]]:[F[x]]]", "[:[z][B[z]]]")

    def test_equivalent_instances_are_pruned(self):
        # The argument changes but the unmet premise Q(a) stays the same.
        self.assertEqual(len(self.constant_trials("a")), 1)
        self.exercise("[a][b][C[b]][[C[b]]:[Q[b]]][[x][F[]][Q[a]]:[F[x]]]", "[:[z][B[z]]]", False)

    def test_backward_chaining_through_derived_rule(self):
        first = "[[A[x]]:[B[x]]]"
        second = "[[B[x]]:[[C[x]]:[G[x]]]]"
        pieces = ["[A[x]]", "[C[x]]", first, second]
        trial = self.exercise("[x]" + "".join(pieces), "[G[x]]")
        self.assertIn("Backward chaining through derived rules", labels(trial["strategy_tree"]))
        for i, removed in enumerate(pieces):
            with self.subTest(removed=removed):
                rest = pieces[:i] + pieces[i + 1:]
                self.exercise("[x]" + "".join(rest), "[G[x]]", False)


if __name__ == "__main__":
    unittest.main()
