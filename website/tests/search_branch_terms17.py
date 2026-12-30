"""Offline tests for guarded intermediate terms and independent case splits."""
from contextlib import ExitStack
import importlib
from time import monotonic
import unittest
from search_separation import ROOT, runtime


def eq(x, y):
    return f"[P[]][P[{x}]]:[P[{y}]]"


def either(x, y):
    return f"[R[]][u][[{x}]:[R[u]]][[{y}]:[R[u]]]:[R[u]]"


class GuardedCases(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(html))
        cls.search = importlib.import_module("ada_search")

    def check(self, method, laws, request, expected=True):
        ada = self.editor.ada
        ada.notebook(printing=False, mode="console")
        theory = ada.argument(name="Abstract", theme="theory", dialect="original")
        for law in laws:
            theory.assume(ada.exp(law))
        branch = ada.argument(theory._branch(), theme="fitch", dialect="original")
        goal = ada.exp(request)
        scope = self.search._AnonymousScope(branch, goal)
        results = method(scope.trial, scope.request, monotonic() + 2)
        self.assertEqual(bool(results), expected, request)
        if expected:
            (_, plan), = results
            self.assertTrue(self.editor._reuse_proof(scope.trial._branch(), scope.request, plan))
            original = scope.translate(plan)
            self.assertTrue(self.editor._reuse_proof(branch, goal, original))
            return self.search.cost(original)

    def test_common_parameter_must_agree(self):
        costs = set()
        for names in (("K", "J", "L", "F", "R", "Q"),
                      ("Tie", "Bind", "Wrap", "Lift", "Ready", "OK")):
            with self.subTest(names=names):
                k, j, l, f, r, q = names
                formula = eq(f"{j}[x][y]", f"{l}[{f}[x][t]][{f}[y][t]]")
                laws = [f"[{k}[][]][{j}[][]][{l}[][]][{f}[][]][{r}[]][{q}[]]",
                        f"[[x][y][t][{k}[x][t]][{k}[y][t]]:[{formula}]]",
                        f"[[x][t][{k}[x][t]]:[{r}[{f}[x][t]]]]",
                        f"[[x][y][{r}[x]][{r}[y]]:[{q}[{l}[x][y]]]]"]
                for second in ("b", "d"):
                    target = f"[[a][b][c][d][{k}[a][b]][{k}[c][{second}]]:[{q}[{j}[a][c]]]]"
                    cost = self.check(self.search._middle_proposals, laws, target, second == "b")
                    if cost:
                        costs.add(cost)
        self.assertEqual(len(costs), 1)

    def test_witness_in_each_branch(self):
        target = "[[x][Enabled[x]]:[:[t][Allows[x][t]]]]"
        left = ":[a][Allows[x][a]][Gold[a]]"
        for right, expected in ((":[b][Allows[x][b]][Silver[b]]", True),
                                (":[b][Silver[b]]", False)):
            with self.subTest(right=right):
                laws = ["[Enabled[]][Allows[][]][Gold[]][Silver[]]",
                        f"[[x][Enabled[x]]:[{either(left, right)}]]"]
                self.check(self.search._fork_proposals, laws, target, expected)

    def test_all_cross_cases_are_required(self):
        costs = set()
        for a, b, c in (("A", "B", "C"), ("Flag", "Wax", "Tin")):
            with self.subTest(root=a):
                choices = either(f"{b}[x][y]", f"{c}[x][y]")
                laws = [f"[{a}[][]][{b}[][]][{c}[][]]",
                        f"[[x][y][{a}[x][y]]:[{choices}]]",
                        f"[[x][y][z][{b}[x][y]][{b}[x][z]]:[{eq('y', 'z')}]]",
                        f"[[x][y][z][{c}[x][y]][{c}[x][z]]:[{eq('y', 'z')}]]",
                        f"[[x][y][z][{b}[x][y]][{c}[x][z]]:[[T[]][u]:[T[u]]]]"]
                target = f"[[x][y][z][{a}[x][y]][{a}[x][z]]:[{eq('y', 'z')}]]"
                costs.add(self.check(self.search._fork_proposals, laws, target))
                for i in (2, 3, 4):
                    self.check(self.search._fork_proposals, laws[:i] + laws[i+1:], target, False)
        self.assertEqual(len(costs), 1)


if __name__ == "__main__":
    unittest.main()
