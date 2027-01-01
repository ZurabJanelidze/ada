"""Checked nested results and their frozen paths in ADA v65."""
from pathlib import Path
import sys
from unittest import TestCase, main

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src/editor"))
import ada_v65 as ada
import ada_v64 as previous


class Extraction(TestCase):
    def setUp(self):
        ada.notebook(printing=False, mode="console")
        self.root = ada.argument()
        self.root.assume("a", "b", "P[]", "Q[]", "R[][]")

    @staticmethod
    def result(parent, *facts):
        proof = ada.argument(parent)
        proof.restate(*facts)
        proof.end()
        return proof

    def test_all_crossed_assumptions_and_only_their_opening_prefixes(self):
        section = ada.argument(self.root)
        section.assume("x", "P[x]")
        sub = ada.argument(section)
        sub.assume("Q[x]", "Q[x]")
        inner = ada.argument(sub)
        inner.assume("y", "R[x][y]")
        proof = self.result(inner, "P[x]")
        before = proof(), proof.end(), tuple(proof._steps)
        for block in (inner, sub, section):
            block.assume("P[b]")
        self.assertEqual(section.extract(proof), "[[Q[x]][Q[x]][y][R[x][y]]:[P[x]]]")
        for block in (inner, sub, section):
            block.end(ada.N)
        expected = "[[x][P[x]][Q[x]][Q[x]][y][R[x][y]]:[P[x]]]"
        self.assertEqual(self.root.extract(proof), expected)
        self.assertIn("Extraction of Argument", ada._notebook[-1])
        self.assertEqual(self.root.conclude(proof), expected)
        later = ada.argument(self.root)
        self.assertEqual(later.deduce(ada.close(proof)), expected)
        self.assertEqual(later.rewrite(ada.close(proof)), expected)
        self.assertEqual((proof(), proof.end(), tuple(proof._steps)), before)
        later.proof()

    def test_theorems_own_inference_is_preserved_after_specialising_section(self):
        section = ada.argument(self.root)
        section.assume("x", "P[x]", "Q[x]")
        theorem = ada.argument(section)
        theorem.assume("y", "R[x][y]")
        theorem.restate("P[x]")
        self.assertEqual(theorem.end(), "[[y][R[x][y]]:[P[x]]]")
        target = ada.argument(self.root)
        target.assume("x", "P[a]")
        rule = target.extract(theorem)
        self.assertNotIn("[x]", rule)
        self.assertNotIn("P[x]", rule)
        self.assertEqual(len(ada.components(rule)), 1)
        before = target()
        with self.assertRaises(ValueError):
            target.rewrite(ada.use(theorem, "a", full_only=True))
        self.assertEqual(target(), before)
        target.assume("Q[a]")
        specialised = target.deduce(ada.use(theorem, "[x]%[a]", full_only=True))
        self.assertTrue(ada.semanticEquivalence(
            specialised, "[[y][R[a][y]]:[P[a]]]", ["P[]", "R[][]", "a"]))
        target.assume("R[a][b]")
        self.assertEqual(target.rewrite(ada.use(specialised, "b", full_only=True)), "[P[a]]")

    def test_shared_parent_and_unfinished_sibling_theories(self):
        first = ada.argument(self.root)
        first.assume("T[]", "T[a]")
        subsection = ada.argument(first)
        proof = self.result(subsection, "T[a]")
        second = ada.argument(self.root)
        child = ada.argument(second)
        self.assertEqual(child.extract(proof), "[[T[]][T[a]]:[T[a]]]")
        child.assume("P[a]")
        self.assertEqual(child.rewrite(ada.use(proof, "P[]", full_only=True)), "[P[a]]")
        with self.assertRaises(ValueError):
            ada.argument().extract(proof)
        with self.assertRaises(ValueError):
            child.restate("T[a]")

    def test_no_future_result_even_after_parent_finished_or_new_child_opens(self):
        first = ada.argument(self.root)
        first.assume("P[a]")
        proof = ada.argument(first)
        proof.restate("P[a]")
        early = ada.argument(self.root)
        with self.assertRaises(ValueError):
            early.extract(proof)
        proof.end()
        late = ada.argument(self.root)
        first.end(ada.N)
        for receiver in (early, ada.argument(early)):
            with self.assertRaises(ValueError):
                receiver.extract(proof)
            self.assertEqual(receiver(), "@[]")
        self.assertEqual(late.extract(proof), "[[P[a]]:[P[a]]]")
        other = ada.argument(self.root)
        orphan = ada.argument(other)
        orphan.assume("Q[b]")
        orphan.restate("Q[b]")
        other.end(ada.N)
        orphan.end()
        with self.assertRaises(ValueError):
            self.root.extract(orphan)

    def test_private_steps_and_discarded_results_stay_private(self):
        section = ada.argument(self.root)
        section.assume("P[a]", "Q[a]")
        proof = ada.argument(section)
        proof.restate("Q[a]")
        proof.restate("P[a]")
        proof.end()
        discarded = ada.argument(section)
        discarded.restate("P[a]")
        discarded.end(ada.N)
        receiver = ada.argument(self.root)
        for selection in (ada.close(proof, "Q[a]"), ada.use(ada.close(proof, "Q[a]")),
                          ada.cite(proof), ada.close(discarded), ada.cite("P[a]")):
            with self.assertRaises(ValueError):
                receiver.rewrite(selection)
            self.assertEqual(receiver(), "@[]")

    def test_witness_is_fresh_on_each_use_and_never_an_input(self):
        rule = self.root.assume("[x]:[w][R[x][w]]")
        section = ada.argument(self.root)
        section.assume("u")
        witness, fact = ada.components(section.conclude(rule, "u"))
        proof = self.result(section, fact)
        section.end(ada.N)
        receiver = ada.argument(self.root)
        receiver.assume(witness)
        a, b = [receiver.rewrite(ada.use(proof, "a", full_only=True)) for _ in range(2)]
        self.assertNotEqual(a, b)
        for result in (a, b):
            name, relation = ada.components(result)
            self.assertNotEqual(name, witness)
            self.assertEqual(relation, "R[a][" + name + "]")
        with self.assertRaises(ValueError):
            receiver.rewrite(ada.use(proof, "a", "b", full_only=True))

    def test_witness_dependent_assumption_cannot_escape(self):
        rule = self.root.assume(":[w][P[w]]")
        section = ada.argument(self.root)
        _, fact = ada.components(section.conclude(rule))
        section.assume(fact, "Q[a]")
        proof = self.result(section, "Q[a]")
        before = self.root()
        with self.assertRaisesRegex(ValueError, "Witness"):
            self.root.extract(proof)
        self.assertEqual(self.root(), before)

    def test_shared_parameters_and_generated_names_remain_fixed_until_crossed(self):
        rule = self.root.assume(":[w][P[w]]")
        common = ada.argument(self.root)
        common.assume("u", "P[u]")
        w, fact = ada.components(common.conclude(rule))
        section = ada.argument(common)
        section.assume("u", w, "Q[u]")
        proof = self.result(section, "P[u]", fact)
        self.assertEqual(common.extract(proof), f"[[Q[u]]:[P[u]][{fact}]]")
        receiver = ada.argument(common)
        self.assertEqual(receiver.extract(proof), f"[[Q[u]]:[P[u]][{fact}]]")
        self.assertEqual(self.root.extract(proof), f"[[u][P[u]][Q[u]]:[{w}][P[u]][{fact}]]")

    def test_staged_result_gets_its_actual_assumptions_and_publication_boundary(self):
        section = ada.argument(self.root)
        section.assume("u", "P[u]")
        branch = section._branch()
        result = self.result(branch, "P[u]")
        early = ada.argument(self.root)
        with self.assertRaises(ValueError):
            self.root.extract(result)
        section._accept_branch(branch)
        section.assume("Q[u]")
        with self.assertRaises(ValueError):
            early.extract(result)
        self.assertEqual(ada.argument(self.root).extract(result), "[[u][P[u]]:[P[u]]]")

    def test_new_declarations_in_common_parent_cannot_capture_earlier_parameters(self):
        section = ada.argument(self.root)
        section.assume("u", "P[u]")
        proof = self.result(section, "P[u]")
        self.root.assume("u")
        extracted = self.root.extract(proof)
        self.assertNotIn("[u]", extracted)
        self.assertTrue(ada.semanticEquivalence(
            extracted, "[[v][P[v]]:[P[v]]]", ["P[]", "u"]))

    def test_absent_and_explicit_empty_blocks(self):
        self.root.assume("P[a]")
        section = ada.argument(self.root)
        bare = self.result(section, "P[a]")
        section.assume()
        empty = self.result(section, "P[a]")
        zero = ada.argument(section)
        zero.conclude(ada.N)
        zero.end()
        self.assertEqual(self.root.extract(bare), "[P[a]]")
        self.assertEqual(self.root.extract(empty), "[:[P[a]]]")
        self.assertEqual(self.root.extract(empty, apply=True), "[P[a]]")
        self.assertEqual(self.root.extract(zero), "[:]")
        self.assertEqual(self.root.extract(zero, apply=True), ada.N)

    def test_assembler_keeps_assumptions_and_does_not_create_evidence(self):
        context = "[P[]][a]"
        projected = ada.extraction_statement(
            ["[P[]][x]", "[x][P[x]]", "[P[x]]"], "[P[x]]", context=context)
        self.assertEqual(projected, "[[x][P[x]][P[x]]:[P[x]]]")
        with self.assertRaises(ValueError):
            self.root.restate(projected)
        self.assertEqual(ada.extraction_statement((), "[P[z]]", context=context,
                                                  witnesses=["z"]), "[z][P[z]]")
        with self.assertRaises(ValueError):
            ada.extraction_statement(["[P[z]]"], "[P[a]]", context=context, witnesses=["z"])

    def test_old_kernel_has_its_original_boundary(self):
        previous.notebook(printing=False, mode="console")
        root = previous.argument()
        root.assume("P[]", "a", "P[a]")
        proof = previous.argument(previous.argument(root))
        proof.end("P[a]")
        with self.assertRaises(ValueError):
            root.conclude(proof)


if __name__ == "__main__":
    main()
