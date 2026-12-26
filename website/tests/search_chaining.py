"""Offline rule and equation checks. Run with python3 -B tests/search_chaining.py."""
from contextlib import ExitStack
import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


class SearchChaining(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(html))
        cls.search = importlib.import_module("ada_search")

    def context(self, *symbols):
        ada = self.editor.ada
        ada.notebook(printing=False, mode="console")
        theory = ada.argument(name="Example", theme="theory", dialect="original")
        for symbol in symbols:
            theory.assume(symbol)
        return theory

    def check(self, theory, request, tactic, label, expected=True):
        ada = self.editor.ada
        branch = ada.argument(theory._branch(), theme="fitch", dialect="original")
        goal = ada.exp(request)
        scope = self.search._AnonymousScope(branch, goal)
        proposals = tactic(scope.trial, scope.request, monotonic() + 2)
        self.assertEqual(bool(proposals), expected, request)
        if expected:
            (strategy, proof), = proposals
            self.assertEqual(strategy, label)
            self.assertTrue(self.editor._reuse_proof(scope.trial._branch(), scope.request, proof))
            translated = scope.translate(proof)
            self.assertTrue(self.editor._reuse_proof(branch, goal, translated))
            return translated
        self.assertFalse(self.search.propose(branch, goal, (), {}, 1, similar=False,
                                            pattern=None, max_depth=14, max_attempts=4096))

    def test_rule_chaining_under_a_local_hypothesis(self):
        costs = set()
        for names in (("Active", "Pass", "Mark", "Trust", "Ready"),
                      ("Brass", "Ice", "Orbit", "Pin", "Dry")):
            with self.subTest(names=names):
                a, p, m, t, r = names
                theory = self.context(a + "[]", p + "[]", m + "[][]", t + "[][]", r + "[]")
                theory.assume(f"[[x][{a}[x]]:[[u][{p}[u]]:[{m}[x][u]]]]")
                theory.assume(f"[[x][y][{m}[x][y]]:[{t}[y][x]]]")
                theory.assume(f"[[x][[v][{p}[v]]:[{t}[v][x]]]:[{r}[x]]]")
                for guard, expected in ((f"[{a}[b]]", True), (f"[{a}[c]]", False), ("", False)):
                    goal = f"[[b][c]{guard}:[{r}[b]]]"
                    proof = self.check(theory, goal, self.search._branch_proposals,
                                       "Scoped rule chaining", expected)
                    if expected:
                        costs.add(self.search.cost(proof))
                # The temporary hypothesis about v cannot yield an unconditional fact about c.
                goal = f"[[b][c][{a}[b]]:[{r}[b]][{t}[c][b]]]"
                self.check(theory, goal, self.search._branch_proposals, "Scoped rule chaining", False)

        self.assertEqual(len(costs), 1)

    def test_local_coordinates_follow_their_owners_even_before_declaration(self):
        normalize = self.search._branch_local_names
        fixed = frozenset(("Box[][][][]", "Tag[][]", "Joint[][]", "Pair[][]"))
        def read(x):
            return normalize(self.editor.ada.exp(x), fixed)

        left = read("Box[Tag[y][Pair[y][x]]][x][z][Joint[x][z]]")
        self.assertEqual(left, read("Box[Tag[p][Pair[p][a]]][a][b][Joint[a][b]]"))
        self.assertNotEqual(left, read("Box[Tag[p][Pair[a][p]]][a][b][Joint[a][b]]"))
        self.assertNotEqual(left, read("Box[Tag[p][Pair[p][a]]][a][b][Joint[b][a]]"))

    def test_infer_predicate_from_a_bound_coordinate_and_keep_outer_guard(self):
        costs = set()
        for box, relation, guard, use in (("Pack", "Link", "Valid", "Use"),
                                         ("Block", "Match", "Safe", "Try")):
            theory = self.context(box + "[][][]", relation + "[][]", guard + "[]", use + "[][]")
            theory.assume(f"[[a][F[]][{guard}[a]]:[[v][{use}[v][{box}[i][a][F[i]]]]:[F[v]]]]")
            for permit, expected in (("a", True), ("b", False)):
                goal = (f"[[a][b][u][{guard}[{permit}]]"
                        f"[{use}[u][{box}[z][a][{relation}[b][z]]]]:[{relation}[b][u]]]")
                proof = self.check(theory, goal, self.search._branch_proposals,
                                   "Scoped rule chaining", expected)
                if expected:
                    costs.add(self.search.cost(proof))
        self.assertEqual(len(costs), 1)

    def test_predicate_parameters_remain_visible_inside_a_bound_term(self):
        for slots, first, arg in (('[]', '', ''), ('[][]', '[a]', '[x]')):
            theory = self.context('Safe[]', 'Hit[][]', 'Pack[][][]')
            theory.assume(f'[[a][F{slots}][Safe[a]]:'
                          f'[[v][Hit[v][Pack[i][a][F{first}[i]]]]:[F{first}[v]]]]')
            for nested in (False, True):
                inner = f'[T{slots}][Hit[z][Pack[w][x][T{arg}[w]]]]:[T{arg}[z]]'
                tail = f':[{inner}]' if nested else inner
                for guard in ('x', 'y'):
                    goal = f'[[x][y][z][Safe[{guard}]]{tail}]'
                    with self.subTest(goal=goal):
                        self.check(theory, goal, self.search._branch_proposals,
                                   'Scoped rule chaining', guard == 'x')

    def test_new_compound_input_still_needs_its_own_condition(self):
        for supported in (True, False):
            theory = self.context("c", "Ready[]", "Wrap[]", "Hit[][]", "Goal[]")
            theory.assume("[[x]:[[Hit[Wrap[x]][x]]:[Goal[c]]]]")
            if supported:
                theory.assume("[[y][Ready[y]]:[Ready[Wrap[y]]]]")
            goal = "[[a][Ready[a]][[t]:[[Ready[t]]:[Hit[t][a]]]]:[Goal[c]]]"
            self.check(theory, goal, self.search._branch_proposals, "Scoped rule chaining", supported)

    def test_match_a_bound_predicate_in_a_defining_equation(self):
        theory = self.context("Box[][][]", "Valid[]", "Chosen[]", "Link[][]")
        theory.assume("[[r][a][H[]][Valid[a]][[P[]][P[r]]:[P[Box[t][a][H[t]]]]]:"
                      "[Chosen[r]][[z][Link[z][r]]:[H[z]]]]")
        for left, guard, predicate, expected in (
            ("r", "a", "F", True), ("a", "a", "F", False),
            ("r", "r", "F", False), ("r", "a", "G", False),
        ):
            goal = (f"[[r][a][F[]][G[]][Valid[{guard}]][[Q[]][Q[{left}]]:"
                    f"[Q[Box[i][a][{predicate}[i]]]]]:[Chosen[r]][[y][Link[y][r]]:[F[y]]]]")
            with self.subTest(goal=goal), self.editor._uniform_scope(True):
                self.check(theory, goal, self.search._obligation_proposals,
                           "Scoped rule obligations", expected)

    def test_transport_guarded_outputs_of_a_bound_definition(self):
        for box, pick in (("Pack", "Use"), ("Fold", "Keep")):
            theory = self.context("Good[]", "Pair[][]", pick + "[][]", box + "[][][]")
            theory.assume("[u][Good[u]]:[Good[Pair[u][u]]]")
            instance = f"{box}[i][a][F[i]]"
            theory.assume(f"[a][F[]]:[[Good[a]]:[Good[{instance}]]]"
                          f"[[z][{pick}[z][{instance}]]:[{pick}[z][a]][F[z]]]"
                          f"[[z][{pick}[z][a]][F[z]]:[{pick}[z][{instance}]]]")
            definition = f"[Alias[][]][[x][y]:[[P[]][P[Alias[x][y]]]:[P[{box}[j][Pair[x][x]][{pick}[j][y]]]]]]"
            theory.learn_definition(theory.assume(self.editor.ada.exp(definition)))
            for guard, parameter in (("x", "y"), ("y", "y"), ("x", "x")):
                goal = (f"[[x][y][Good[{guard}]]:[Good[Alias[x][y]]]"
                        f"[[t][{pick}[t][Alias[x][y]]]:[{pick}[t][Pair[x][x]]][{pick}[t][{parameter}]]]"
                        f"[[t][{pick}[t][Pair[x][x]]][{pick}[t][y]]:[{pick}[t][Alias[x][y]]]]]")
                with self.subTest(box=box, guard=guard, parameter=parameter), self.editor._uniform_scope(True):
                    self.check(theory, goal, self.search._obligation_proposals,
                               "Scoped rule obligations", guard == "x" and parameter == "y")

    def test_select_a_needed_result_when_a_sibling_uses_a_new_term(self):
        theory = self.context("Source[][]", "Needed[]", "Also[]", "Combine[][]", "Permit[]")
        theory.assume("[x][y][Source[x][y]][Permit[x]]:[Needed[y]][Also[Combine[x][y]]]")
        for guard, ok in (("a", True), ("b", False)):
            goal = f"[[a][b][Source[a][b]][Permit[{guard}]]:[Needed[b]]]"
            with self.subTest(guard=guard):
                self.check(theory, goal, self.search._obligation_proposals,
                           "Scoped rule obligations", ok)

    def test_transfer_requires_the_inner_formation_condition(self):
        costs = set()
        for names in (("Hot", "Cool", "Frame", "Seal"), ("Tile", "Gem", "Cut", "Polish")):
            with self.subTest(names=names):
                h, c, f, s = names
                theory = self.context(h + "[]", c + "[]")
                for law in (f"[{f}[]][[x][{h}[x]]:[{c}[{f}[x]]]]",
                            f"[{s}[]][[z]:[[P[]][P[{s}[z]]]:[P[{f}[z]]]]]"):
                    theory.learn_definition(theory.assume(self.editor.ada.exp(law)))
                for guard, expected in ((f"[{h}[a]]", True), (f"[{h}[b]]", False), ("", False)):
                    goal = f"[[a][b]{guard}:[{c}[{s}[a]]]]"
                    proof = self.check(theory, goal, self.search._equational_proposals,
                                       "Equational transfer", expected)
                    if expected:
                        costs.add(self.search.cost(proof))
        self.assertEqual(len(costs), 1)


if __name__ == "__main__":
    unittest.main()
