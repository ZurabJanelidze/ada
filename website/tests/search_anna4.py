"""Strict, anonymous replay of new Anna strategies, with missing-premise controls."""

from contextlib import ExitStack
import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


def eq(left, right):
    return f"[[Q[]][Q[{left}]]:[Q[{right}]]]"


class AnnaStrategies(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        cls.editor = stack.enter_context(runtime((ROOT / "public/editor/index.html").read_text()))
        cls.search = importlib.import_module("ada_search")
        cls.anna = importlib.import_module("ada_anna")

    def attempt(self, method, tokens, laws, goal, expected):
        ada = self.editor.ada
        ada.notebook(printing=False, mode="console")
        theory = ada.argument(name="Example", theme="theory", dialect="original")
        for token in tokens.split():
            theory.assume(token)
        for law in laws:
            theory.assume(ada.exp(law))
        proof = ada.argument(theory, theme="fitch", dialect="original")
        request = ada.exp(goal)
        scope = self.search._AnonymousScope(proof, request)
        recipe = method(scope.trial, scope.request, monotonic() + 2)
        self.assertEqual(bool(recipe), expected)
        self.assertFalse(proof._steps)
        if recipe:
            self.assertTrue(self.editor._reuse_proof(scope.trial, scope.request, recipe))
            self.assertTrue(self.editor._reuse_proof(proof, request, scope.translate(recipe)))

    def test_strengthen_a_predicate_through_a_universal_property(self):
        law = "[[F[]][F[c]][[x][T[x]][F[x]]:[F[s[x]]]]:[[x][T[x]]:[F[x]]]]"
        # An elimination rule suggests a stronger property of x.
        strong = lambda t: f"[[y][R[y][{t}]]:[J[y]]]"
        rules = (
            law,
            f'[[J[]][x][T[x]]{strong("x")}:[J[x]]]',
            f'[[J[]][B[J[]]]:{strong("c")}]',
            f'[[J[]][x][T[x]]{strong("x")}:{strong("s[x]")}]',
        )
        goal = "[[J[]][B[J[]]]:[[x][T[x]]:[J[x]]]]"
        for omit in (None, 0, 1, 2, 3):
            self.attempt(
                self.anna._lift_plan,
                "B[] R[][] T[] s[] c",
                [f for i, f in enumerate(rules) if i != omit],
                goal,
                omit is None,
            )

    def test_guard_a_conclusion_by_equality_to_a_compound_term(self):
        law = "[[F[]][F[c]][[x][T[x]][F[x]]:[F[s[x]]]]:[[x][T[x]]:[F[x]]]]"
        base = f'[[a][i][A[a]][P[i]]{eq("c","f[a]")}:[Q[a][i]]]'
        step = f'[[a][i][x][A[a]][P[i]]{eq("s[x]","f[a]")}:[Q[a][i]]]'
        goal = "[[a][A[a]][T[f[a]]]:[[i][P[i]]:[Q[a][i]]]]"
        for rules in ((law, base, step), (law, base), (law, step), (base, step)):
            self.attempt(self.anna._lift_plan, "T[] s[] c A[] P[] f[] Q[][]", rules, goal, len(rules) == 3)

    def test_deferred_predicate_argument(self):
        # Matching the grouped condition determines H at two occurrences
        # of x. Its instance at b still requires the independent third rule.
        laws = (
            "[[F[]][z][A[z]][B[F[]]]:[:[[x][U[x]]:[C[z][x][F[x]]]]]]",
            "[[H[]][a][b][R[a][b]][:[[x][U[x]]:[H[x]]]][H[b]]:[H[a]]]",
            "[[F[]][z][A[z]]:[C[z][z][F[z]]]]",
        )
        goal = "[[G[]][a][b][A[b]][B[G[]]][R[a][b]]:[C[b][a][G[a]]]]"
        for omit in (None, 0, 1, 2):
            with self.subTest(omit=omit):
                self.attempt(
                    self.anna._closure_plan,
                    "A[] B[] C[][][] R[][] U[]",
                    [f for i, f in enumerate(laws) if i != omit],
                    goal,
                    omit is None,
                )

    def test_unfold_equivalence_and_transfer(self):
        # The local equality can transfer the fact only after the forward step.
        premise = f'[[y][U[y]]{eq("y", "z")}:[P[y]]]'
        definition = (f"[[z][C[z]]:{premise}]", f"[[z]{premise}:[C[z]]]")
        goal = "[[x][P[x]]:[C[F[x]]]]"
        for extra in ((), ("[[x][P[x]]:[P[F[x]]]]",)):
            self.attempt(self.anna._closure_plan, "P[] U[] C[] F[]", definition + extra, goal, bool(extra))

    def test_intermediate_predicate_in_a_group(self):
        goal = "[:[[x][P[F[x]]]:[P[x]]]]"
        for extra in ((), ("[[x][P[x]]:[B[x]]]",)):
            laws = ("[[x][B[F[x]]]:[P[x]]]",) + extra
            self.attempt(self.anna._bounds_plan, "P[] F[] B[]", laws, goal, bool(extra))

    def test_both_branches_must_close(self):
        goal = "[[x][y][K[x][y]]:[[F[]][F[x]]:[F[y]]]]"
        for end in ("x", "y"):
            law = (
                "[[x][y][K[x][y]]:[[R[]][z][[[F[]][F[x]]:[F[y]]]:[R[z]]]"
                "[[[F[]][F[y]]:[F[" + end + "]]]:[R[z]]]:[R[z]]]]"
            )
            self.attempt(self.anna._closure_plan, "K[][]", [law], goal, end == "x")

    def test_hypothesis_opens_under_a_guard(self):
        mapping = "[[x][T[x]]:[B[f[x]]]]"
        equal = f"[[x][T[x]]:{eq('f[x]', 'g[x]')}]"
        target = "[z][T[z]]:[B[g[z]]]"
        for premises in (mapping + equal, mapping, equal):
            goal = f"[[f[]][g[]][:{premises}]:[{target}]]"
            self.attempt(self.anna._bounds_plan, "T[] B[]", (), goal, premises == mapping + equal)

    def test_abstract_an_equation_and_compose_rewrites(self):
        # Instantiate the unrestricted predicate with equality of two
        # arbitrary images. Neither of the instantiated premises is given.
        law = "[[H[]][H[d]][[x][T[x]][H[x]]:[H[k[x]]]]:[[x][T[x]]:[H[x]]]]"
        base = eq("f[d]", "g[d]")
        a = f"[[x][T[x]]:{eq('f[k[x]]', 'u[f[x]]')}]"
        b = f"[[x][T[x]]:{eq('g[k[x]]', 'u[g[x]]')}]"
        target = f"[[x][T[x]]:{eq('f[x]', 'g[x]')}]"
        for omit in (None, base, a, b):
            given = "".join(x for x in (base, a, b) if x != omit)
            goal = f"[[f[]][g[]][u[]][:{given}]:{target}]"
            self.attempt(self.anna._bounds_plan, "T[] d k[]", (law,), goal, omit is None)

    def test_alias_and_projection_need_independent_evidence(self):
        specialise = "[[U[]][x][V[U[]]][[y][U[y]]:[U[y]]][A[x]]:[U[x]]]"
        step = "[[x][A[f[x]]]:[A[x]]]"
        equality = eq("z", "f[x]")
        goal = f"[[H[]][x][z][A[z]][V[H[]]]{equality}:[H[x]]]"
        self.attempt(self.anna._bounds_plan, "V[] A[] f[]", (specialise, step), goal, True)
        self.attempt(
            self.anna._bounds_plan, "V[] A[] f[]", (specialise, step), goal.replace(equality, ""), False
        )

    def test_eliminate_a_denied_branch(self):
        choice = "[F[]][z][[A[x]]:[F[z]]][[B[x]]:[F[z]]]:[F[z]]"
        second = choice.replace("A[x]", "D[x]")
        rules = (
            f"[[x][K[x]]:[{choice}]]",
            f"[[x][{choice}]:[K[x]]]",
            f"[[x][C[x]]:[{second}]]",
            f"[[x][{second}]:[C[x]]]",
        )
        tokens = "K[] C[] A[] B[] D[]"
        self.attempt(
            self.anna._comparison_plan, tokens, rules, "[[x][K[x]][[C[x]]:[[R[]][u]:[R[u]]]]:[A[x]]]", True
        )
        self.attempt(self.anna._comparison_plan, tokens, rules, "[[x][K[x]]:[A[x]]]", False)

    def test_reverse_an_implication_inside_a_denied_goal(self):
        tokens = "A[][] T[]"
        rules = ("[[x][y][A[x][y]]:[A[y][x]]]", "[[x][y][T[x]][[A[y][x]]:[[R[]][u]:[R[u]]]]:[A[x][y]]]")
        classical = "[z][Q[]][[[Q[z]]:[[R[]][u]:[R[u]]]]:[[R[]][u]:[R[u]]]]:[Q[z]]"
        self.attempt(
            self.anna._comparison_plan, tokens, rules, f"[[x][y][T[x]][{classical}]:[A[x][y]]]", True
        )
        self.attempt(self.anna._comparison_plan, tokens, rules, "[[x][y][T[x]]:[A[x][y]]]", False)

    def test_quantified_conclusion_with_a_local_equation(self):
        tokens = "S[] V[] n[] q[] c"
        rules = ("[[J[]][[x][S[x]][J[x]]:[J[n[x]]]][[t][V[t]]:[J[q[t]]]]:[[x][S[x]]:[J[x]]]]",)
        step = "[x][S[x]][P[x]]:[P[n[x]]]"
        same = "[t][V[t]]:[[R[]][R[c]]:[R[q[t]]]]"
        goal = f"[[P[]][P[c]][{step}][{same}]:[[x][S[x]]:[P[x]]]]"
        self.attempt(self.anna._comparison_plan, tokens, rules, goal, True)
        self.attempt(self.anna._comparison_plan, tokens, rules, goal.replace(f"[{same}]", ""), False)


if __name__ == "__main__":
    unittest.main()
