"""Offline checks for joint witness matching. Run python3 -B tests/search_witnesses.py."""
from contextlib import ExitStack
import importlib
import string
from time import monotonic
import unittest

from search_separation import ROOT, runtime


class JointWitnesses(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(html))
        cls.search = importlib.import_module("ada_search")

    def check(self, target, expected=True, *, guarded_definition=False):
        ada = self.editor.ada
        plans = []
        for shift in (0, 5):
            with self.subTest(target=target, shift=shift):
                letters = string.ascii_uppercase
                rename = str.maketrans(letters, letters[shift:] + letters[:shift])

                def read(source):
                    return ada.exp(source.translate(rename))

                ada.notebook(printing=False, mode="console")
                theory = ada.argument(name="Trial", theme="theory", dialect="original", auto_declare=True)
                theory.assume(read("[P[]][Q[][]][R[][]][T[]][U[][]][B[]][J[]]"))
                if guarded_definition:
                    definition = read(
                        "[V[]][[u][B[u]]:[[F[]][F[V[u]]]:[F[:[m][n][Q[u][m]][R[m][n]][P[n]]]]]]"
                    )
                else:
                    definition = read(
                        "[V[]][[u]:[[F[]][F[V[u]]]:[F[:[m][n][B[u]][Q[u][m]][R[m][n]][P[n]]]]]]"
                    )
                theory.assume(definition)
                theory.learn_definition(definition, origin="axiom")
                theory.assume(read("[[w][P[w]][J[w]]:[x][y][U[w][x]][Q[x][y]][T[y]]]"))
                theory.assume(read("[[w][T[w]]:[P[w]]]"))
                branch = ada.argument(theory._branch(), theme="fitch", dialect="original")
                goal = read(target)
                scope = self.search._AnonymousScope(branch, goal)
                choices = self.search._bundle_proposals(scope.trial, scope.request, monotonic() + 2)
                self.assertEqual(bool(choices), expected)
                if expected:
                    (_, plan), = choices
                    self.assertTrue(self.editor._reuse_proof(scope.trial._branch(), scope.request, plan))
                    self.assertTrue(self.editor._reuse_proof(branch, goal, scope.translate(plan)))
                plans.append(choices)
        self.assertEqual(len(plans), 2)
        self.assertEqual(plans[0], plans[1])

    def test_fold_requires_one_consistent_assignment(self):
        self.check("[[u][a][b][B[u]][Q[u][a]][R[a][b]][P[b]]:[V[u]]]")
        self.check("[[u][a][b][Q[u][a]][R[a][b]][P[b]]:[V[u]]]", False)
        self.check("[[u][a][b][c][B[u]][Q[u][a]][R[c][b]][P[b]]:[V[u]]]", False)

    def test_open_definition_preserves_shared_outputs(self):
        self.check("[[u][V[u]]:[x][y][Q[u][x]][R[x][y]][P[y]]]")
        self.check("[[u][V[u]]:[x][y][Q[u][x]][R[y][x]][P[y]]]", False)

    def test_definition_guard_required_in_both_directions(self):
        self.check("[[u][a][b][B[u]][Q[u][a]][R[a][b]][P[b]]:[V[u]]]", guarded_definition=True)
        self.check("[[u][a][b][Q[u][a]][R[a][b]][P[b]]:[V[u]]]", False, guarded_definition=True)
        self.check("[[u][a][b][B[a]][Q[u][a]][R[a][b]][P[b]]:[V[u]]]", False, guarded_definition=True)
        self.check("[[u][B[u]][V[u]]:[x][y][Q[u][x]][R[x][y]][P[y]]]", guarded_definition=True)
        self.check("[[u][V[u]]:[x][y][Q[u][x]][R[x][y]][P[y]]]", False, guarded_definition=True)
        self.check("[[u][v][B[v]][V[u]]:[x][y][Q[u][x]][R[x][y]][P[y]]]", False, guarded_definition=True)

    def test_output_rule_requires_every_guard(self):
        target = ":[x][y][U[a][x]][Q[x][y]][P[y]]]"
        self.check("[[a][P[a]][J[a]]" + target)
        self.check("[[a][P[a]]" + target, False)
        self.check("[[a][J[a]]" + target, False)
        self.check("[[a][b][P[a]][J[b]]" + target, False)
        self.check("[[a][b][P[a]][J[a]][T[b]]:[x][U[b][x]]]", False)


if __name__ == "__main__":
    unittest.main()
