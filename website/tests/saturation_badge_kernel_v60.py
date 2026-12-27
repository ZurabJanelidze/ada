"""Check the v60 saturation badges directly against the recorded deductions."""
from itertools import product
from unittest import TestCase, main

from deduce_kernel_v60 import ada


class SaturationBadge(TestCase):
    def setUp(self):
        ada.notebook(printing=False, mode="console")

    def argument(self):
        proof = ada.argument(auto_declare=False)
        proof.assume("a", "b", "c", "P[]", "E[][]", "R[][][]", "H[][][][]")
        return proof

    def test_no_replacements_and_empty_maps(self):
        proof = self.argument()
        self.assertEqual(proof.replacementBadge(), "S0I0")
        source = proof.assume("[x]:[P[x]]")
        proof.deduce(source, "[x]%[[V[]]:[V[a]]]")
        source = proof.assume("[F[][][]]:[F[a][b][c]]")
        proof.deduce(source, "[x][y][z][F[x][y][z]]%[P[a]]")
        self.assertEqual(proof.replacementBadge(), "S0I0")

    def test_unsaturated_expression_still_receives_its_qualifier(self):
        proof = self.argument()
        proof.assume("[F[]][F[]]:[F[a]]")
        self.assertFalse(proof.isSaturated())
        self.assertEqual(proof.replacementBadge(), "I0")

    def test_unsaturated_replacement_still_receives_its_qualifier(self):
        for body, expected in (("E[a][]", "I0"), ("R[x][y][]", "I0"),
                               ("E[x][]", "I1"), ("R[y][x][]", "I2"),
                               ("R[x][x][]", "")):
            with self.subTest(body=body):
                proof = self.argument()
                source = proof.assume("[F[][]]:[P[a]]")
                proof.deduce(source, "[x][y][F[x][y]]%[" + body + "]")
                self.assertEqual(ada.order(proof()), 0)
                self.assertFalse(proof.isSaturated())
                self.assertEqual(proof.replacementBadge(), expected)

    def test_all_maps_from_one_to_four_occurrences_to_three_arguments(self):
        # Equal input values make all output formulas of a given arity
        # identical. The badge must come from the map that produced them.
        for n, name in enumerate("PERH", 1):
            for positions in product((1, 2, 3), repeat=n):
                if positions == (1, 2, 3):
                    suffix = "I0"
                elif len(set(positions)) < n:
                    suffix = ""
                elif positions == tuple(sorted(positions)):
                    suffix = "I1"
                else:
                    suffix = "I2"
                body = name + "".join("[" + "xyz"[p-1] + "]" for p in positions)
                with self.subTest(positions=positions):
                    for named in (True, False):
                        proof = self.argument()
                        source = proof.assume("[F[][][]]:[F[a][a][a]]")
                        if named:
                            proof.deduce(source, "[x][y][z][F[x][y][z]]%[" + body + "]")
                        else:
                            proof.rewrite(ada.use(source, (name + "[]" * n, positions)))
                        self.assertEqual(proof.replacementBadge(), f"S{n}" + suffix)

    def test_number_of_uses_does_not_change_the_domain(self):
        proof = self.argument()
        source = proof.assume("[F[]]:[F[a]][F[b]][F[c]]")
        proof.deduce(source, "[t][F[t]]%[P[t]]")
        self.assertEqual(proof.replacementBadge(), "S1I0")
        proof.conclude(source, "E[][]")
        self.assertEqual(proof.replacementBadge(), "S2")

    def test_omitted_input_and_nested_occurrences_in_the_body(self):
        proof = self.argument()
        source = proof.assume("[F[][][]][G[][]]:[G[a][b]]")
        proof.conclude(source, ada.N, ada.abstract(("x", "y"), "E[P[y]][P[x]]"))
        self.assertEqual(proof.replacementBadge(), "S2I2")
        other = self.argument()
        other.assume(source)
        other.deduce(source, "[x][y][G[x][y]]%[E[P[y]][P[x]]]")
        self.assertEqual(other.replacementBadge(), "S2I2")

    def test_simultaneous_replacements_even_when_a_result_is_discarded(self):
        proof = self.argument()
        first = proof.assume("[F[][][]]:[F[a][b][c]]")
        second = proof.assume("[G[][]]:[G[a][b]]")
        proof.deduce(ada.use(first, "[x][y][z][F[x][y][z]]%[R[x][y][z]]"),
                     ada.use(second, "[x][y][G[x][y]]%[E[y][x]]"), order=(1,))
        self.assertEqual(proof.replacementBadge(), "S3I2")

    def test_range_and_independent_maxima(self):
        proof = self.argument()
        rule = proof.assume("[F[][][]]:[F[a][b][c]]")
        start = len(proof._steps)
        proof.deduce(rule, "[x][y][z][F[x][y][z]]%[E[z][z]]")
        proof.deduce(rule, "[x][y][z][F[x][y][z]]%[R[x][y][z]]")
        self.assertEqual(proof.replacementBadge(), "S3")
        for left, right, expected in ((0, 0, (0, 0)), (0, 1, (2, 3)),
                                      (1, 2, (3, 0)), (0, 2, (3, 3))):
            self.assertEqual(ada._replacement_grade(
                proof._steps, proof._display_notes, start+left, start+right), expected)
        with self.assertRaises(ValueError):
            ada._replacement_grade(proof._steps, proof._display_notes, start, start+3)

    def test_unused_replacement_in_cited_conditional_and_subargument(self):
        for method in ("deduce", "rewrite", "conclude"):
            with self.subTest(method=method):
                parent = self.argument()
                source = parent.assume("[F[][]][P[a]]:[P[a]]")
                child = ada.argument(parent, auto_declare=False)
                child.deduce(source, "[x][y][F[x][y]]%[E[y][x]]")
                child.end()
                self.assertEqual(child.replacementBadge(), "S2I2")
                self.assertEqual(parent.replacementBadge(), "S0I0")
                if method == "conclude":
                    parent.conclude(child)
                else:
                    getattr(parent, method)(ada.close(child))
                self.assertEqual(parent.replacementBadge(), "S2I2")


if __name__ == "__main__":
    main()
