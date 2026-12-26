"""Guarded predicate construction and local term activation under renaming."""
from contextlib import ExitStack
import importlib
import string
from time import monotonic
import unittest

from search_separation import ROOT, runtime


class PredicateConstruction(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(html))
        cls.search = importlib.import_module("ada_search")

    def check(self, method, declarations, target, expected=True, *, definition=None):
        ada = self.editor.ada
        results = []
        for offset in (0, 7):
            with self.subTest(target=target, offset=offset):
                alphabet = string.ascii_uppercase
                rename = str.maketrans(alphabet, alphabet[offset:] + alphabet[:offset])

                def read(value):
                    return ada.exp(value.translate(rename))

                ada.notebook(printing=False, mode="console")
                theory = ada.argument(name="Trial", theme="theory", dialect="original", auto_declare=True)
                theory.assume(read(declarations[0]))
                if definition:
                    law = read(definition)
                    theory.assume(law)
                    theory.learn_definition(law, origin="axiom")
                for rule in declarations[1:]:
                    theory.assume(read(rule))
                branch = ada.argument(theory._branch(), theme="fitch", dialect="original")
                goal = read(target)
                scope = self.search._AnonymousScope(branch, goal)
                choices = method(scope.trial, scope.request, monotonic() + 2)
                self.assertEqual(bool(choices), expected)
                if expected:
                    (_, plan), = choices
                    self.assertTrue(self.editor._reuse_proof(scope.trial._branch(), scope.request, plan))
                    self.assertTrue(self.editor._reuse_proof(branch, goal, scope.translate(plan)))
                results.append(choices)
        self.assertEqual(len(results), 2)
        self.assertEqual(results[0], results[1])
        return results[0]

    def test_constructed_predicate_must_satisfy_all_conditions(self):
        method = self.search._support_proposals
        laws = [
            "[A[]][B[]][G[]][L[][]][W[][]]",
            "[[x][F[]][P[]][G[x]][[u][A[u]]:[P[F[u]]][A[u]]][[v][P[v]]:[B[v]]]:[z][L[z][x]][W[z][F[]]]]",
        ]
        target = ":[z][L[z][x]][W[z][F[]]]]"
        choices = self.check(method, laws, "[[x][F[]][G[x]][[u][A[u]]:[B[F[u]]]]" + target)
        self.assertEqual(choices[0][0], "Predicate synthesis")
        self.check(method, laws, "[[x][F[]][G[x]]" + target, False)
        self.check(method, laws, "[[x][F[]][[u][A[u]]:[B[F[u]]]]" + target, False)
        self.check(method, laws, "[[x][F[]][H[]][G[x]][[u][A[u]]:[B[H[u]]]]" + target, False)

    def test_local_output_must_have_a_definition(self):
        method = self.search._support_proposals
        laws = [
            "[A[]][B[]][C[][]][K[][]][L[][]]",
            "[[x][y][F[]][H[]][A[x]][[P[]][P[y]]:[P[C[x][H[]]]]][[u][B[u]]:[H[F[u]]]]:[L[y][F[]]][K[x][H[]]]]",
        ]
        target = ":[z][L[z][F[]]][K[x][H[]]]]"
        choices = self.check(method, laws, "[[x][F[]][H[]][A[x]][[u][B[u]]:[H[F[u]]]]" + target)
        self.assertEqual(choices[0][0], "Output specialisation")
        self.check(method, laws, "[[x][F[]][H[]][A[x]]" + target, False)
        self.check(method, laws, "[[x][F[]][H[]][[u][B[u]]:[H[F[u]]]]" + target, False)

    def test_named_abstraction_cannot_replace_an_open_slot(self):
        method = self.search._support_proposals
        laws = [
            "[A[]][B[]][C[][]][K[]][L[][]]",
            "[[x][y][F[]][H[]][A[x]][[P[]][P[y]]:[P[C[x][H[]]]]][[u][B[u]]:[H[F[u]]]]:[L[y][F[]]][K[x]]]",
        ]
        target = ":[z][L[z][F[]]][K[x]]]"
        self.check(method, laws, "[[x][F[]][H[]][A[x]][[u][B[u]]:[H[F[u]]]]" + target)
        self.check(method, laws, "[[x][F[]][H[]][A[x]]" + target, False)

    def test_matching_a_parameter_shared_with_a_nested_premise(self):
        method = self.search._thin_proposals
        laws = [
            "[T[]][G[]][V[][]]",
            "[[x][H[]][V[x][H[]]][[u][G[u]]:[H[u]]]:[T[x]]]",
        ]
        self.check(method, laws, "[[a][F[]][V[a][F[]]][[w][G[w]]:[F[w]]]:[T[a]]]")
        self.check(method, laws, "[[a][F[]][V[a][F[]]]:[T[a]]]", False)
        self.check(method, laws, "[[a][F[]][I[]][V[a][F[]]][[w][G[w]]:[I[w]]]:[T[a]]]", False)

    def test_both_orientations_require_their_guards(self):
        method = self.search._dual_proposals
        definition = "[D[]][[u]:[[P[]][P[D[u]]]:[P[F[C[u]]]]]]"
        laws = [
            "[A[]][B[]][C[]][F[]][G[]]",
            "[[x][G[x]]:[A[D[x]]]]",
            "[[x][G[x]]:[B[F[C[x]]]]]",
        ]
        for result in ("A[F[C[x]]]", "B[D[x]]"):
            self.check(method, laws, f"[[x][G[x]]:[{result}]]", definition=definition)
            self.check(method, laws, f"[[x][y][G[y]]:[{result}]]", False, definition=definition)

    def test_witness_terms_activate_a_guarded_rule(self):
        method = self.search._span_proposals
        laws = [
            "[A[]][B[]][C[]][D[]][E[]][Z[]]",
            "[[u][A[u]][B[C[u]]]:[z][D[z]][[P[]][P[u]]:[P[Z[z]]]]]",
            "[[z][D[z]]:[E[Z[z]]]]",
        ]
        self.check(method, laws, "[[x][A[x]][B[C[x]]]:[E[x]]]")
        self.check(method, laws, "[[x][A[x]]:[E[x]]]", False)
        self.check(method, laws, "[[x][y][A[x]][B[C[y]]]:[E[x]]]", False)
        self.check(method, laws[:-1], "[[x][A[x]][B[C[x]]]:[E[x]]]", False)


if __name__ == "__main__":
    unittest.main()
