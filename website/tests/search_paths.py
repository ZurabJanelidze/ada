"""Synthetic equality regressions. Run with python3 -B tests/search_paths.py."""
from contextlib import ExitStack
import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


def eq(a, b):
    return f"[[P[]][P[{a}]]:[P[{b}]]]"


class EqualityPaths(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(html))
        cls.search = importlib.import_module("ada_search")

    def check(self, symbols, laws, goal, expected=True, aligned=False):
        ada = self.editor.ada
        ada.notebook(printing=False, mode="console")
        theory = ada.argument(name="Example", theme="theory", dialect="original")
        for value in (*symbols, *laws):
            theory.assume(ada.exp(value))
        branch = ada.argument(theory, theme="fitch", dialect="original")
        target = ada.exp(goal)
        scope = self.search._AnonymousScope(branch, target)
        tactic = self.search._aligned_proposals if aligned else self.search._path_proposals
        proposals = tactic(scope.trial, scope.request, monotonic() + 2)
        self.assertEqual(bool(proposals), expected, goal)
        if expected:
            (strategy, proof), = proposals
            self.assertEqual(strategy, "Aligned facts" if aligned else "Equational paths")
            self.assertTrue(self.editor._reuse_proof(scope.trial._branch(), scope.request, proof))
            self.assertTrue(self.editor._reuse_proof(branch, target, scope.translate(proof)))
            return self.search.cost(proof)

    def test_guarded_equation_in_an_enclosing_term(self):
        scores = set()
        for guard, encode, observe, wrap in (("Lit", "Print", "Scan", "Dot"),
                                             ("Cold", "Make", "Peel", "Pin")):
            with self.subTest(symbol=encode):
                symbols = (guard + "[]", encode + "[][][]", observe + "[]", wrap + "[]")

                def term(x, y, z):
                    return f"{encode}[{x}][{y}][{z}]"

                nested = f"{observe}[{term('x','y','z')}]"
                law = f"[[x][y][z][{guard}[y]]:{eq(nested, wrap+'[z]')}]"
                premise = eq(term('a', 'b', 'c'), term('d', 'e', 'f'))
                wanted = eq(f"{wrap}[f]", f"{wrap}[c]")
                for guards, success in (("be", True), ("b", False), ("e", False), ("bg", False)):
                    conditions = ''.join(f"[{guard}[{t}]]" for t in guards)
                    goal = f"[[a][b][c][d][e][f][g]{conditions}{premise}:{wanted}]"
                    score = self.check(symbols, (law,), goal, success)
                    if success:
                        scores.add(score)
                # Equality of applications alone implies no equality of arguments.
                goal = f"[[a][b][c][d][e][f]{premise}:{eq('a', 'd')}]"
                self.check(symbols, (), goal, False)
        self.assertEqual(len(scores), 1)

    def test_reversed_and_independent_inputs(self):
        for op in ("Ink", "Crate"):
            symbols = (op + "[][][]", "Leaf[]")
            left = f"{op}[Leaf[a]][b][a]"
            right = f"{op}[Leaf[c]][d][e]"
            base = "[a][b][c][d][e]" + eq("c", "a") + eq("b", "d")
            self.check(symbols, (), f"[{base}{eq('a', 'e')}:{eq(left, right)}]")
            self.check(symbols, (), f"[{base}:{eq(left, right)}]", False)

    def test_retaining_witnesses_and_their_guards(self):
        for seen, valid, light, code in (("Stamp", "Check", "Ink", "Code"),
                                         ("Blue", "Loud", "Fast", "Dial")):
            symbols = tuple(s + "[]" for s in (seen, valid, light, code))
            body = f"[w][{valid}[w]][{light}[w]]" + eq("t", f"{code}[w]")
            expose = f"[[t]:[[{seen}[t]]:[:{body}]]]"
            guard = f"[{valid}[x]][{valid}[y]]"
            compare = eq(f"{code}[x]", f"{code}[y]")
            recover = f"[[x][y]{guard}{compare}:{eq('x', 'y')}]"
            base = f"[a][b][{seen}[{code}[a]]]"
            for arg, success in (("a", True), ("b", False)):
                goal = f"[{base}[{valid}[{arg}]]:[{light}[a]]]"
                self.check(symbols, (expose, recover), goal, success, aligned=True)
            goal = f"[{base}[{valid}[a]]:[{light}[a]]]"
            self.check(symbols, (expose,), goal, False, aligned=True)

    def test_two_guards_for_an_aligned_fact(self):
        symbols = ("Warm[]", "Shade[]", "Ink[]", "Wire[][]")
        first = "[[x][Warm[x]]:" + eq("Ink[Shade[x]]", "x") + "]"
        second = "[[x][y][Wire[x][y]]:[Wire[Ink[x]][Ink[y]]]]"
        base = "[a][b][Wire[Shade[a]][Shade[b]]]"
        for guards, success in (("ab", True), ("a", False), ("b", False)):
            conditions = ''.join(f"[Warm[{c}]]" for c in guards)
            goal = f"[{base}{conditions}:[Wire[a][b]]]"
            self.check(symbols, (first, second), goal, success, aligned=True)

    def test_sibling_hypothesis_does_not_escape(self):
        ab, cd = eq("a", "b"), eq("c", "d")
        goal = f"[[a][b][c][d][k[a]]:[{ab}:{ab}][{cd}:{ab}]]"
        self.check(("k[]",), (), goal, False)


if __name__ == "__main__":
    unittest.main()
