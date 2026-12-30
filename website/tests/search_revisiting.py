"""Synthetic local sequents. Run with python3 -B tests/search_revisiting.py."""
from contextlib import ExitStack
import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


REVISIT = "Context-Sensitive Goal Revisiting"
# B implies C, C implies G, and (B implies G) implies G.
CHAIN = "[[B[x]]:[C[x]]][[C[x]]:[G[x]]][[[B[x]]:[G[x]]]:[G[x]]]"


class Revisiting(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(html))
        cls.search = importlib.import_module("ada_search")

    def problem(self, premises, conclusion="[G[x]]", rename=None):
        ada = self.editor.ada
        ada.notebook(printing=False, mode="console")
        theory = ada.argument(name="Example", theme="theory", dialect="original")
        text = f"[[x]{premises}:{conclusion}]"
        names = str.maketrans(rename or {})
        for letter in "BCDEG":
            if letter in text:
                theory.assume(letter.translate(names) + "[]")
        return ada.argument(theory, theme="fitch", dialect="original"), ada.exp(text.translate(names))

    def plan(self, branch, goal):
        scope = self.search._AnonymousScope(branch, goal)
        planner = self.search._LocalPlans(512, monotonic() + 2)
        proof = planner.solve(scope.trial, scope.request, 12)
        if proof:
            self.assertTrue(self.editor._reuse_proof(branch._branch(), goal, scope.translate(proof)))
        return proof, planner.revisited

    def selected(self, branch, goal):
        row = {}
        proof = self.search.propose(branch, goal, (), row, 2, similar=False, pattern=None,
                                    max_depth=12, max_attempts=4096)
        self.assertTrue(proof)
        self.assertTrue(self.editor._reuse_proof(branch, goal, proof))
        return row["economy"]

    def test_reopen_under_new_assumption_and_replay_after_renaming(self):
        plans = []
        for rename in (None, {"B": "Target", "C": "Link", "G": "Input", "x": "value"}):
            with self.subTest(rename=rename):
                branch, goal = self.problem(CHAIN, rename=rename)
                proof, revisited = self.plan(branch, goal)
                self.assertTrue(proof)
                self.assertTrue(revisited)
                plans.append(proof)
                score = self.selected(branch, goal)
                self.assertEqual(score["strategy"], REVISIT)
                self.assertEqual((score["selected_count"], score["selected_depth"]), (3, 5))
        self.assertEqual(plans[0], plans[1])

    def test_cycle_without_evidence(self):
        proof, _ = self.plan(*self.problem("[[B[x]]:[G[x]]][[G[x]]:[B[x]]]"))
        self.assertFalse(proof)

    def test_derived_rule_changes_evidence(self):
        # C supplies the missing rule B implies G without opening a subproof.
        proof, revisited = self.plan(*self.problem("[B[x]][C[x]][[C[x]]:[[B[x]]:[G[x]]]]"))
        self.assertTrue(proof)
        self.assertTrue(revisited)

    def test_child_assumption_cannot_escape(self):
        # The nested proof discharges B. It cannot supply B alongside G.
        proof, _ = self.plan(*self.problem(CHAIN, "[G[x]][B[x]]"))
        self.assertFalse(proof)

    def test_only_the_selected_branch_gets_credit(self):
        # The nested route could prove B implies G, but it also needs E.
        # The successful route just applies C implies D and D implies G.
        branch, goal = self.problem(
            "[C[x]][[C[x]]:[D[x]]][[D[x]]:[G[x]]][[[B[x]]:[G[x]]][E[x]]:[G[x]]]"
        )
        proof, revisited = self.plan(branch, goal)
        self.assertTrue(proof)
        self.assertFalse(revisited)
        self.assertEqual(self.selected(branch, goal)["strategy"], "Direct proof")


if __name__ == "__main__":
    unittest.main()
