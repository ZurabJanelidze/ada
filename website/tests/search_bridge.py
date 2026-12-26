"""Direct definition and equality regressions. Run with python3 -B tests/search_bridge.py."""
from contextlib import ExitStack
import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


def equality(x, y):
    return f"[[H[]][H[{x}]]:[H[{y}]]]"


class DefinitionAndEquationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(html))
        cls.search = importlib.import_module("ada_search")

    def theory(self, symbols, laws=()):
        ada = self.editor.ada
        ada.notebook(printing=False, mode="console")
        theory = ada.argument(name="Example", theme="theory", dialect="original")
        for item in (*symbols, *laws):
            theory.assume(ada.exp(item))
        return theory

    def exercise(self, tactic, theory, goal, expected=True):
        ada = self.editor.ada
        branch = ada.argument(theory._branch(), theme="fitch", dialect="original")
        target = ada.exp(goal)
        scope = self.search._AnonymousScope(branch, target)
        results = tactic(scope.trial, scope.request, monotonic() + 2)
        self.assertEqual(bool(results), expected, goal)
        if expected:
            (_, proof), = results
            self.assertTrue(self.editor._reuse_proof(scope.trial._branch(), scope.request, proof))
            self.assertTrue(self.editor._reuse_proof(branch, target, scope.translate(proof)))
            return self.search.cost(proof)

    def test_definition_with_a_nested_rule(self):
        scores = set()
        for label, fact, test, pair in (("Badge", "Fold", "Glow", "Thread"),
                                        ("Rune", "Blue", "Tall", "Paint")):
            with self.subTest(label=label):
                theory = self.theory((fact + "[]", test + "[]", pair + "[][]"))
                def pieces(x):
                    return f"[{fact}[{x}]][[u][{test}[u]]:[{pair}[{x}][u]]]"
                law = f"[{label}[]][[a]:" + equality(f"{label}[a]", ":" + pieces('a')) + "]"
                theory.learn_definition(theory.assume(self.editor.ada.exp(law)))
                tactic = self.search._collect_proposals
                pack = self.exercise(tactic, theory, f"[[p]{pieces('p')}:[{label}[p]]]")
                unpack = self.exercise(tactic, theory, f"[[p][{label}[p]]:{pieces('p')}]")
                scores.add((pack, unpack))
                self.exercise(tactic, theory, f"[[p][{fact}[p]]:[{label}[p]]]", False)
                self.exercise(tactic, theory, f"[[p][q][{label}[p]]:{pieces('q')}]", False)
        self.assertEqual(len(scores), 1)

    def test_term_for_a_selected_witness(self):
        for link, mark, op in (("Lead", "Star", "Tint"), ("Note", "Wind", "Cut")):
            symbols = (link + "[][]", mark + "[]", op + "[]", "Open[]")
            give = f"[[x][Open[x]]:[y][{link}[y][x]]]"
            first = f"[[v][u][{link}[v][u]]:[{mark}[v]]]"
            second = f"[[v][u][{link}[v][u]]:" + equality(f"{op}[v]", "u") + "]"
            goal = f"[[a][Open[a]]:[:[b][{mark}[b]]" + equality(f"{op}[b]", "a") + "]]"
            laws = (give, first, second)
            tactic = self.search._bridge_proposals
            self.exercise(tactic, self.theory(symbols, laws), goal)
            for i in range(len(laws)):
                self.exercise(tactic, self.theory(symbols, laws[:i] + laws[i + 1:]), goal, False)

    def test_equality_requires_a_shared_endpoint(self):
        for op in ("Wash", "Mould"):
            theory = self.theory((op + "[]",))
            first = equality(f"{op}[a]", "c")
            target = equality(f"{op}[a]", f"{op}[b]")
            for value, expected in (("c", True), ("d", False)):
                second = equality(f"{op}[b]", value)
                goal = f"[[a][b][c][d]{first}{second}:{target}]"
                self.exercise(self.search._bridge_proposals, theory, goal, expected)


if __name__ == "__main__":
    unittest.main()
