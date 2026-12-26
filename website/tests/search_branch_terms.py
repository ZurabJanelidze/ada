"""Offline checks for branch-local terms. Run python3 -B tests/search_branch_terms.py."""
from contextlib import ExitStack
import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


def equality(left, right):
    return f"[P[]][P[{left}]]:[P[{right}]]"


def alternative(*cases):
    branches = "".join(f"[[{case}]:[T[r]]]" for case in cases)
    return f"[T[]][r]{branches}:[T[r]]"


class BranchTerms(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(html))
        cls.search = importlib.import_module("ada_search")

    def check(self, laws, target, expected=True):
        ada = self.editor.ada
        ada.notebook(printing=False, mode="console")
        theory = ada.argument(name="Trial", theme="theory", dialect="original")
        for law in laws:
            theory.assume(ada.exp(law))
        branch = ada.argument(theory._branch(), theme="fitch", dialect="original")
        goal = ada.exp(target)
        scope = self.search._AnonymousScope(branch, goal)
        choices = self.search._case_proposals(scope.trial, scope.request, monotonic() + 2)
        self.assertEqual(bool(choices), expected)
        if expected:
            (_, plan), = choices
            self.assertTrue(self.editor._reuse_proof(scope.trial._branch(), scope.request, plan))
            translated = scope.translate(plan)
            self.assertTrue(self.editor._reuse_proof(branch, goal, translated))
            return self.search.cost(translated)

    def test_witnesses_stay_in_their_branches(self):
        costs = set()
        for pairs in ((("New", "retag"), ("Old", "copy")),
                      (("Loose", "tie"), ("Worn", "fix")),
                      (("Cold", "ice"), ("Warm", "heat"), ("Hot", "boil"))):
            with self.subTest(pairs=pairs):
                symbols = "".join(f"[{p}[]][{f}[]]" for p, f in pairs)
                cases = [f":[u][{p}[u]][{equality('x', f + '[u]')}]" for p, f in pairs]
                laws = ["[Start[]][OK[]]" + symbols,
                        f"[[x][Start[x]]:[{alternative(*cases)}]]",
                        f"[[x][y][{equality('x', 'y')}]:[{equality('y', 'x')}]]"]
                steps = [f"[[u][{p}[u]]:[OK[{f}[u]]]]" for p, f in pairs]
                target = "[[x][Start[x]]:[OK[x]]]"
                cost = self.check(laws + steps, target)
                if len(pairs) == 2:
                    costs.add(cost)
                for i in range(len(steps)):
                    self.check(laws + steps[:i] + steps[i + 1:], target, False)
                self.check(laws + steps, "[[x][y][Start[x]]:[OK[y]]]", False)
        self.assertEqual(len(costs), 1)

    def test_nested_substitution_in_a_witness(self):
        laws = ["[Stamped[]][Permit[]][Stamp[][]][Fixed][Other]"]
        target = f"[[x][Stamped[x]]:[:[u][Permit[u]][{equality('x', 'Stamp[u][Fixed]')}]]]"
        for value in ("Fixed", "Other"):
            with self.subTest(value=value):
                emit = (f"[[x][Stamped[x]]:[a][b][Permit[a]]"
                        f"[{equality('x', 'Stamp[a][b]')}][{equality('b', value)}]]")
                self.check(laws + [emit], target, value == "Fixed")


if __name__ == "__main__":
    unittest.main()
