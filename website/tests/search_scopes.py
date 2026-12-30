"""Schematic catalogue examples, including isolation and attribution of subroutines."""

from contextlib import ExitStack
import importlib
from time import monotonic
import unittest
from unittest.mock import patch

from search_separation import ROOT, runtime


class ScopedProofs(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf8")
        cls.editor = stack.enter_context(runtime(html))
        cls.solver = importlib.import_module("ada_search")

    def attempt(self, tokens, laws, request, method, expected, parent=None, absent=False):
        ada = self.editor.ada
        ada.notebook(printing=False, mode="console")
        theory = ada.argument(name="Example", theme="theory", dialect="original", auto_declare=True)
        for symbol in tokens.split():
            theory.assume(symbol)
        if method == "equational":
            theory.introduce("D[]", ("x",), "T[x]")
        for law in laws.split():
            theory.assume(ada.exp(law))
        proof = ada.argument(theory, theme="fitch", dialect="original")
        goal = ada.exp(request)
        scope = self.solver._AnonymousScope(proof, goal)
        propose = getattr(self.solver, "_" + method + "_proposals")
        result = propose(scope.trial, scope.request, monotonic() + 2)
        if absent:
            self.assertFalse(result)
            return
        self.assertTrue(result)
        label, recipe = result[0]
        self.assertEqual(label, expected)
        primary, tree = self.solver._proposal_trace(label, recipe, scope.trial._fixed_tokens)
        self.assertEqual(primary, parent or label)
        self.assertEqual(tree[0]["strategy"], primary)
        if parent:
            self.assertEqual(tree[0]["children"][0]["strategy"], label)
        self.assertTrue(self.editor._reuse_proof(scope.trial, scope.request, recipe))
        self.assertTrue(self.editor._reuse_proof(proof, goal, scope.translate(recipe)))
        return tree

    def test_predicate_constraints_in_nested_scopes(self):
        # The two facts at k can arrive in different scopes. Every hypothesis
        # used to construct the predicate must be available at the right input.
        law = '[[P[]][P[c]][[j][D[j]][P[j]]:[P[f[j]]]]:[[x][D[x]]:[P[x]]]]'
        prefix = ('[A[]][B[]][A[c]][B[c]][[t][D[t]][A[t]]:[A[f[t]]]]'
                  '[[t][D[t]][A[t]][B[t]]:[B[f[t]]]]')
        for inner in ('[k][D[k]][A[k]]:[B[k]]', '[k][D[k]]:[[A[k]]:[B[k]]]'):
            target = f'[{prefix}:[{inner}]]'
            for missing in ('', '[B[c]]', '[D[k]]'):
                with self.subTest(inner=inner, missing=missing):
                    self.attempt('c D[] f[]', law, target.replace(missing, '', 1),
                                 'schema_completion', 'Retaining constraints in a predicate argument',
                                 absent=bool(missing))

    def test_predicate_constraints_do_not_cross_binders(self):
        # A new binder introduces a fresh input. Evidence
        # for the outer input must not count for the inner one.
        law = '[[U[]][[i][Source[i]]:[U[i]]]:[[j][Dest[j]]:[U[j]]]]'
        given = '[Test[]][[i][Source[i]]:[Test[i]]]'
        for inner, missing in (('[k][Dest[k]]:[Test[k]]', False),
                               ('[k][Dest[k]]:[[j]:[Test[j]]]', True)):
            with self.subTest(inner=inner):
                self.attempt('Source[] Dest[]', law, f'[{given}:[{inner}]]',
                             'schema_completion', 'Retaining constraints in a predicate argument',
                             absent=missing)

    def test_predicate_component_from_specialized_projection(self):
        # The condition for B(t) is a projection at t=c, but not at t=d.
        # Neither fact is in the premises. The second instance must fail.
        rule = ('[[F[]][F[c]][[u][F[u]]:[F[f[u]]]]:[[k][B[k]]:[F[k]]]] '
                '[[v][B[v]]:[B[f[v]]]]')
        claim = ('[[T[]][T[c]][[w][B[w]][T[w]]:[T[f[w]]]]:'
                 '[[k][B[k]]:[T[k]]]]')
        for base in ('c', 'd'):
            with self.subTest(base=base):
                law = '[[t][[R[]][R[' + base + ']][R[e]]:[R[t]]]:[B[t]]]'
                self.attempt('B[] f[] c d e', rule + ' ' + law, claim,
                             'schema_completion', 'Retaining constraints in a predicate argument',
                             absent=base != 'c')

    def test_equational_transfer(self):
        args = ("P[] T[]", "", "[[a][P[T[a]]]:[P[D[a]]]]", "equational", "Equational transfer", None)
        self.attempt(*args)

    def test_scoped_rule_saturation(self):
        args = (
            "K[] P[] Q[] R[] S[] f[]",
            "[[x][K[x]]:[[P[x]]:[Q[x]]]] [[x][Q[x]]:[R[x]]] [[x][R[x]]:[S[f[x]]]]",
            "[[a][K[a]]:[[P[a]]:[S[f[a]]]]]",
            "scoped",
            "Scoped rule saturation",
            None,
        )
        self.attempt(*args)

    def test_parameter_lifting(self):
        args = (
            "P[] Q[] K[][]",
            "[[x][P[x]]:[Q[x]]]",
            "[[a][P[K[a][]]]:[Q[K[a][]]]]",
            "joint",
            "Parameter lifting",
            "Joint specialisation",
        )
        tree = self.attempt(*args)
        self.assertEqual(
            tree[0]["children"][0]["children"][0]["strategy"], "Constant Predicate Instantiation"
        )

    def test_joint_specialisation(self):
        args = (
            "P[] Q[] R[][]",
            "[[x][y][R[x][y]]:[P[x]][Q[y]]]",
            "[[a][b][R[a][b]]:[P[a]][Q[b]]]",
            "joint",
            "Joint specialisation",
            None,
        )
        self.attempt(*args)

    def test_hypothetical_closure(self):
        args = (
            "K[] P[] Q[] R[] G[]",
            "[[x][K[x]][[P[x]]:[Q[x]]]:[G[x]]] [[x][P[x]]:[R[x]]] [[x][R[x]]:[Q[x]]]",
            "[[a][K[a]]:[G[a]]]",
            "ground",
            "Hypothetical closure",
            None,
        )
        self.attempt(*args)
        self.attempt(args[0], " ".join(args[1].split()[:-1]), *args[2:], absent=True)

    def test_guarded_congruence(self):
        args = (
            "P[] Q[] U[] V[] W[] H[]",
            "[[x][P[x]]:[[F[]][F[U[x]]]:[F[W[x]]]]] [[x][Q[x]]:[[F[]][F[V[x]]]:[F[W[x]]]]]",
            "[[a][P[a]][Q[a]]:[[F[]][F[H[U[a]]]]:[F[H[V[a]]]]]]",
            "congruence",
            "Guarded congruence",
            None,
        )
        self.attempt(*args)
        self.attempt(args[0], " ".join(args[1].split()[:-1]), *args[2:], absent=True)

    def test_scoped_rule_chaining(self):
        args = (
            "K[] L[] P[] Q[] U[] V[]",
            "[[x][K[x]]:[L[x]]] [[x][L[x]][P[x]]:[U[x]]] [[x][L[x]][Q[x]]:[V[x]]]",
            "[[a][K[a]]:[[P[a]]:[U[a]]][[Q[a]]:[V[a]]]]",
            "branch",
            "Scoped rule chaining",
            None,
        )
        self.attempt(*args)

    def test_intermediate_implication(self):
        args = (
            "H[] P[] K[] D[] R[] f[] c",
            "[[x][H[f[x]]][[P[x]]:[K[c]]]:[D[x]]] [[x][P[x]]:[R[x]]] [[x][R[x]]:[K[c]]]",
            "[[a][H[f[a]]][[D[a]]:[K[c]]]:[K[c]]]",
            "scoped",
            "Intermediate implication",
            "Scoped rule saturation",
        )
        self.attempt(*args)
        self.attempt(args[0], " ".join(args[1].split()[:-1]), *args[2:], absent=True)

    def test_intermediate_implication_with_bound_input(self):
        args = (
            "H[] P[] K[] D[] R[] f[]",
            "[[x][H[f[x]]][[P[x]]:[K[x]]]:[D[x]]] [[x][P[x]]:[R[x]]] [[x][R[x]]:[K[x]]]",
            "[[a][H[f[a]]][[D[a]]:[K[a]]]:[K[a]]]",
            "scoped",
            "Intermediate implication",
            "Scoped rule saturation",
        )
        self.attempt(*args)
        self.attempt(args[0], " ".join(args[1].split()[:-1]), *args[2:], absent=True)

    def test_composite_term_discovery(self):
        args = (
            "T[] f[] g[] h[][] R[][] A[] B[]",
            "[[x][y][R[x][y]]:[T[h[f[x]][g[y]]]]] [[z][T[z]]:[[x][y][A[x]]:[B[y]]]]",
            "[[a][b][R[a][b]][A[f[a]]][B[g[b]]]:[[x][y][A[x]]:[B[y]]]]",
            "ground",
            "Composite term discovery",
            "Hypothetical closure",
        )
        self.attempt(*args)
        with patch.object(self.solver._GroundSearch, "join_terms", return_value=()):
            self.attempt(*args, absent=True)


if __name__ == "__main__":
    unittest.main()
