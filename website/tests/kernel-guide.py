"""Replay examples from The [ADA] kernel with python3 -B tests/kernel-guide.py."""
import sys
from pathlib import Path
from unittest import TestCase, main

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src/editor"))
import ada_v65 as ada


PQ = ("P[]", "Q[]")
I = "[x][P[x]]:[Q[x]]"
J = "[x][P[x]][P[x]]:[Q[x]]"


class KernelGuide(TestCase):
    def setUp(self):
        ada.notebook(printing=False, mode="console")

    def same(self, actual, expected, fixed=()):
        self.assertTrue(ada.semanticEquivalence(actual, expected, fixed), (actual, expected))

    def test_extraction_from_another_section(self):
        theory = ada.argument()
        theory.assume('P[]', 'Q[]', 'a')
        section = ada.argument(theory)
        section.assume('P[a]', 'Q[a]')
        result = ada.argument(section)
        result.restate('P[a]')
        result.end()
        reader = ada.argument(theory)
        self.assertEqual(reader.extract(result), '[[P[a]][Q[a]]:[P[a]]]')

    def test_words_and_freshness(self):
        for word in ("", "[]", "[a]in[f[b]]", I):
            self.assertTrue(ada.isExp(word), word)
        for word in ("][", "P[[a]"):
            self.assertFalse(ada.isExp(word), word)
        for word in ("[x] : [y]", "[x]:[x]", "[P[x]]:[x]"):
            self.assertTrue(ada.isExp(word), word)
            self.assertFalse(ada.isInf(word), word)
        for word in ("[x]:", ":", "[][]:", "!:"):
            self.assertTrue(ada.isInf(word))
        self.assertTrue(ada.isInf(":[x][P[x]]"))
        self.assertTrue(ada.isArg("@[![a][P[a]]:[Q[a]]]"))
        self.assertTrue(ada.isArg(I))
        self.assertTrue(ada.isInf("!" + I))
        self.assertEqual(ada.argumentBlocks(I), ada.argumentBlocks("!" + I))
        self.same(I, "!" + I, PQ)
        self.assertTrue(ada.isReplacement("[x]%[a]"))
        with self.assertRaises(ValueError):
            ada.argument().assume("[x]%[a]")

    def test_saturation_at_each_pin(self):
        for expression, order, ambient_order in (
            ("K[F[]]", 0, 1), ("[F[]][F[]]:[F[a]]", 1, 2),
            ("[F[]]:[F[a]]", 0, 1), ("[]:[P[a]]", 1, 1),
        ):
            for fixed, count in ((("a",), order), (("a", "F[]"), ambient_order)):
                with self.subTest(expression=expression, fixed=fixed):
                    self.assertEqual(ada.order(expression, fixed), count)
                    self.assertEqual(ada.isSaturated(expression, fixed), count == 0)

    def test_simultaneous_and_sequential(self):
        for case in ("together", "later", "given"):
            with self.subTest(case=case):
                proof = ada.argument()
                proof.assume(*PQ, "R[]", "a", "P[a]")
                first = ada.use(proof.assume(I), "a")
                second = ada.use(proof.assume("[y][Q[y]]:[R[y]]"), "a")
                if case == "later":
                    self.assertEqual(proof.rewrite(first), "[Q[a]]")
                    self.assertEqual(proof.rewrite(second), "[R[a]]")
                elif case == "given":
                    proof.assume("Q[a]")
                    self.assertEqual(proof.rewrite(first, second), "[Q[a]][R[a]]")
                else:
                    self.assertEqual(proof.rewrite(first, second), "[Q[a]][[Q[a]]:[R[a]]]")

    def test_selection_and_reordering(self):
        proof = ada.argument()
        proof.assume(*PQ, "R[]", "a", "P[a]")
        rule = proof.assume("[x][P[x]]:[Q[x]][R[x]]")
        selected = ada.use(rule, "a", take=(2, 1, 2))
        result = proof.rewrite(selected, ada.cite("P[a]"), order=(4, 1, 2))
        self.assertEqual(result, "[P[a]][R[a]][Q[a]]")
        self.assertEqual(proof.rewrite(ada.use(rule, "a", keep=(2,), take=(1,))),
                         "[[P[a]]:[Q[a]]]")

    def test_named_replacements_and_badges(self):
        for body, expected, badge in (
            ("R[x][y]", "[R[a][b]]", "S2I0"),
            ("P[y]", "[P[b]]", "S1I1"),
            ("R[y][x]", "[R[b][a]]", "S2I2"),
            ("R[x][x]", "[R[a][a]]", "S2"),
        ):
            with self.subTest(body=body):
                proof = ada.argument()
                proof.assume("P[]", "R[][]", "a", "b")
                rule = proof.assume("[F[][]]:[F[a][b]]")
                self.assertEqual(proof.deduce(rule, f"[x][y][F[x][y]]%[{body}]"), expected)
                self.assertEqual(proof.replacementBadge(), badge)
                self.assertFalse(proof.freeSlotsOnly())
        proof = ada.argument()
        proof.assume("P[]", "a")
        source = proof.assume("[u][G[]]:[G[u]]")
        self.assertEqual(proof.deduce("[[t][G[t]]%[P[t]]][[u]%[a]]", source), "[P[a]]")

    def test_pins_and_sharing(self):
        self.same(I, "[y][P[y]]:[Q[y]]", PQ)
        self.assertFalse(ada.semanticEquivalence(I, "[y][P[y]]:[Q[y]]", PQ + ("x",)))
        self.same("[f[x]][f[y]]", "[f[x]][g[y]]")
        self.assertFalse(ada.semanticEquivalence("[f[]][f[x]][f[y]]", "[f[]][f[x]][g[y]]"))
        self.same("P[x]", "P[y]", PQ)
        self.assertFalse(ada.semanticEquivalence("K[x][P[x]]", "K[x][P[y]]", PQ + ("K[][]",)))
        with self.assertRaises(ValueError):
            ada.exp(f"[P[]][Q[]][x][P[x]][{I}]").apply(I)

    def test_evidence_respects_scope_and_groups(self):
        moved = "[P[y]][y]:[Q[y]]"
        self.assertFalse(ada.semanticEquivalence(I, moved, PQ))
        self.assertTrue(ada.evidenceEquivalence(I, moved, PQ))
        self.assertTrue(ada.evidenceEquivalence("[x][y]:[P[y]]", "[y]:[P[y]]", PQ))
        self.assertFalse(ada.evidenceEquivalence("[x][y]:[P[y]]", "[y]:[P[y]]", PQ + ("x",)))
        proof = ada.argument()
        proof.assume(*PQ, "a")
        proof.assume("[[P[a]][Q[a]]]")
        with self.assertRaises(ValueError):
            proof.restate("P[a]")
        proof.assume("P[a]", "Q[a]")
        self.assertEqual(proof.restate("Q[a]", "P[a]", "Q[a]"), "[Q[a]][P[a]][Q[a]]")

    def test_weakening_and_contraction(self):
        self.assertFalse(ada.semanticEquivalence(I, J, PQ))
        self.assertFalse(ada.evidenceEquivalence(I, J, PQ))
        for source, goal, copies in ((I, J, 2), (J, I, 1)):
            with self.subTest(source=source):
                theory = ada.argument()
                theory.assume(*PQ)
                rule = theory.assume(source)
                with self.assertRaises(ValueError):
                    theory.restate(goal)
                proof = ada.argument(theory)
                proof.assume("u", *(["P[u]"] * copies))
                self.assertEqual(proof.conclude(rule, "u"), "[Q[u]]")
                proof.end()
                result = theory.conclude(proof)
                self.same(result, f"[{goal}]", PQ)
                self.same(theory.end(result), f"[[P[]][Q[]][{source}]:[{goal}]]")

    def test_composition(self):
        theory = ada.argument()
        theory.assume(*PQ, "R[]")
        first = theory.assume(I)
        second = theory.assume("[y][Q[y]]:[R[y]]")
        proof = ada.argument(theory)
        proof.assume("a", "P[a]")
        self.assertEqual(proof.conclude(first, "a"), "[Q[a]]")
        self.assertEqual(proof.conclude(second, "a"), "[R[a]]")
        proof.end()
        self.same(theory.conclude(proof), "[[a][P[a]]:[R[a]]]", PQ + ("R[]",))

    def test_earlier_argument(self):
        theory = ada.argument()
        first = ada.argument(theory)
        first.assume()
        first.conclude(ada.N)
        first.end()
        second = ada.argument(theory)
        second.rewrite(ada.close(first))
        self.assertEqual(second.end(), '[:]')

    def test_two_applications_and_witness_scope(self):
        theory = ada.argument()
        theory.assume("R[][]")
        rule = theory.assume("[x]:[y][R[x][y]]")

        def twice():
            proof = ada.argument(theory)
            u = proof.assume("u")
            v, first = ada.components(proof.conclude(rule, u))
            w, second = ada.components(proof.conclude(rule, v))
            self.assertNotEqual(v, w)
            return proof, u, v, w, first, second

        proof, u, v, w, first, second = twice()
        proof.end(first, second)
        self.same(theory.conclude(proof), "[[u]:[v][w][R[u][v]][R[v][w]]]", ("R[][]",))
        proof, u, v, w, first, second = twice()
        self.assertEqual(proof.end(second), f"[[{u}]:[{v}][{w}][{second}]]")
        # The receiving context can freshen local names from an earlier proof.
        self.same(theory.rewrite(ada.close(proof, w, v, second)),
                  "[[u]:[w][v][R[v][w]]]", ("R[][]",))
        self.same(theory.rewrite(ada.close(proof, v)), "[[u]:[v]]", ("R[][]",))
        proof, u, v, w, first, second = twice()
        proof.assume(f"R[{v}][{u}]")
        with self.assertRaises(ValueError):
            proof.end(second)

    def test_unary_witness_in_private_replay_and_export(self):
        for choice in ("fact", "both", "reverse", "name"):
            with self.subTest(choice=choice):
                theory = ada.argument()
                theory.assume("a")
                rule = theory.assume(":[F[]][F[a]]")
                proof = ada.argument(theory)
                name, fact = ada.components(proof.conclude(rule))
                selection = {"fact": (fact,), "both": (name, fact),
                             "reverse": (fact, name), "name": (name,)}[choice]
                result = proof.end(*selection)
                if choice in ("fact", "both"):
                    self.same(result, "[F[]][F[a]]", ("a",))
                    self.same(proof._replay_transcript(), "@[:[F[]][F[a]]@[F[a]]]", ("a",))
                    self.assertEqual(ada.order(proof._replay_transcript(), ("a",)), 0)
                else:
                    expected = "[F[a]][F[]]" if choice == "reverse" else "[F[]]"
                    self.same(result, expected, ("a",))
                    self.same(proof._replay_transcript(), f"@[:[F[]][F[a]]@{expected}]", ("a",))

    def test_specialisation(self):
        def apply(rule, *inputs):
            fixed = "[G[][]][G[][][]][a][b][c][R[]][P[]][Q[]]"
            return ada.exp(f"{fixed}[{rule}]").apply(rule, *inputs)

        self.assertEqual(ada.order("[s[]]:[s[b]]", ("b",)), 0)
        self.assertEqual(ada.order("[s[]]:[s[b]]", ("b", "s[]")), 1)
        rule = "[F[][][]]:[F[a][b][c]]"
        self.assertEqual(apply(rule, "G[][]"), "[G[a][b]]")
        self.assertEqual(apply(rule, ("G[][][]", [3, 1, 3])), "[G[c][a][c]]")
        self.assertEqual(apply("[F[][]]:[F[a][b]]", "R[G[][]]"), "[R[G[a][b]]]")
        diagonal = ada.abstract(("z",), "G[z][z]")
        self.assertEqual(apply("[F[]]:[F[a]]", diagonal), "[G[a][a]]")
        self.assertEqual(apply("[z][Z[]]:[Z[z]]", ada.N, "P[a]"), "[P[a]]")
        self.assertEqual(apply("[F[][]]:[F[a][b]]", "G[P[]][Q[]]"), "[G[P[a]][Q[b]]]")
        self.assertEqual(apply("[F[]]:[F[a]]", "G[][]"), "[G[a][a]]")
        with self.assertRaises(ValueError):
            apply("[F[][]]:[F[a][b]]", ("G[P[]][Q[]]", [1, 2]))
        with self.assertRaises(ValueError):
            apply("[F[]]:[F[x]]", diagonal)
        with self.assertRaises(ValueError):
            apply("[z][Z[]][Q[z]]:[Z[z]]", ada.N, "P[a]")
        with self.assertRaises(ValueError):
            apply("[]:[P[a]]")

    def test_introduction_requires_one_formula(self):
        proof = ada.argument()
        proof.assume("G[][]", "x", "y")
        statement = proof.introduce("d[]", ("x",), "G[x][x]")
        self.same(statement, "[d[]][[x]:[[H[]][H[d[x]]]:[H[G[x][x]]]]]", ("G[][]",))
        with self.assertRaises(ValueError):
            proof.introduce("M", (), "[[x][y]]")

    def test_fresh_witness_without_axioms(self):
        theory = ada.argument()
        proof = ada.argument(theory)
        proof.assume("P[]", "a", "P[a]")
        b, equality = ada.components(proof.introduce("b", (), "a"))
        identity = ada.argument(proof)
        identity.assume(f"P[{b}]")
        identity.restate(f"P[{b}]")
        identity.end()
        self.assertEqual(proof.conclude(identity), f"[[P[{b}]]:[P[{b}]]]")
        test = ada.abstract(("t",), f"[P[t]]:[P[{b}]]")
        implication = proof.conclude(equality, test)
        self.assertEqual(implication, f"[[P[a]]:[P[{b}]]]")
        self.assertEqual(proof.conclude(implication), f"[P[{b}]]")
        proof.end(f"P[{b}]")
        self.same(theory.conclude(proof), "[[P[]][a][P[a]]:[b][P[b]]]")


if __name__ == "__main__":
    main()
