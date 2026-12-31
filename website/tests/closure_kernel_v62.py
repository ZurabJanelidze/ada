"""Run with python3 -B tests/closure_kernel_v62.py or against an exported ada.py."""
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
if (HERE / "ada.py").is_file():
    import ada
else:
    sys.path.insert(0, str(HERE.parent / "src/editor"))
    try:
        import ada_v62 as ada
    finally:
        sys.path.pop(0)


class Closure(unittest.TestCase):
    def setUp(self):
        self.assertEqual(ada.__version__, "62")
        ada.notebook(printing=False, mode="console")

    def context(self):
        p = ada.argument(auto_declare=False)
        p.assume("a", "P[]", "Q[]", "P[a]", "Q[a]")
        return p

    def test_assembly(self):
        for left in ("", "[]", "[P[a]]", "[P[a]][P[a]]"):
            with self.subTest(left=left):
                self.assertEqual(ada.N.proposition(left, "", "[P[a]][Q[a]]"),
                                 "[" + left + ":[P[a]][Q[a]]]")
                self.assertEqual(ada.N.proposition(left, "", ada.N), ada.N)

    def test_two_closures_and_one_application(self):
        p = ada.argument(auto_declare=False)
        q = ada.argument(p)
        r = ada.argument(q)
        r.assume("[[]]")
        r.restate("[[]]")
        inner, outer = "[[[]]:[[]]]", "[:[[[]]:[[]]]]"
        self.assertEqual(r.end(), inner)
        self.assertEqual(q.conclude(r), inner)
        self.assertEqual(q.end(), outer)
        self.assertEqual(q.end(), outer)
        self.assertEqual(q.conclude(), outer)
        self.assertEqual(q(3), outer)
        self.assertEqual(q.proof_source(), q())
        self.assertEqual(p.conclude(q), outer)
        with self.assertRaises(ValueError):
            p.restate(inner)
        self.assertEqual(p.conclude(outer), inner)
        self.assertEqual(p.conclude(q, apply=True), inner)
        self.assertEqual(p.end(), outer)

    def test_selected_result_and_application(self):
        p = self.context()
        q = ada.argument(p)
        q.comment("P[a]")
        q.restate("P[a]", "Q[a]")
        result = q.end("Q[a]", "P[a]", "Q[a]")
        self.assertEqual(result, "[:[Q[a]][P[a]][Q[a]]]")
        self.assertEqual(q._closing_selection, "[Q[a]][P[a]][Q[a]]")
        self.assertEqual(p.rewrite(ada.close(q)), result)
        self.assertEqual(p.rewrite(ada.close(q, "Q[a]")), "[:[Q[a]]]")
        self.assertEqual(p.rewrite(ada.use(q, take=(2, 1))), "[P[a]][Q[a]]")
        self.assertEqual(p.conclude(q, apply=True), "[Q[a]][P[a]][Q[a]]")
        self.assertEqual(q.end(), result)

    def test_empty_result_and_nonempty_premise_are_distinct(self):
        parent = self.context()
        for premise in ("", "P[a]"):
            proof = ada.argument(parent)
            proof.assume(premise)
            proof.comment("P[a]")
            self.assertEqual(proof.end(), ada.N)
            with self.assertRaises(ValueError):
                parent.conclude(proof, apply=True)
        proof = ada.argument(parent)
        proof.restate("P[a]")
        self.assertEqual(proof.end(ada.N), ada.N)
        proof = ada.argument(parent)
        proof.assume("P[a]")
        proof.restate("Q[a]")
        self.assertEqual(proof.end(), "[[P[a]]:[Q[a]]]")
        prior = parent()
        with self.assertRaises(ValueError):
            parent.conclude(proof, apply=True)
        self.assertEqual(parent(), prior)
        self.assertEqual(parent.conclude(proof), "[[P[a]]:[Q[a]]]")

    def test_no_new_evidence_or_escape(self):
        parent = self.context()
        proof = ada.argument(parent)
        proof.comment("R[a]")
        with self.assertRaises(ValueError):
            proof.end("R[a]")
        with self.assertRaises(ValueError):
            proof.end("[]")
        with self.assertRaises(ValueError):
            proof.end("a")
        self.assertEqual(proof.end("P[a]"), "[:[P[a]]]")
        with self.assertRaises(ValueError):
            ada.argument().conclude(proof, apply=True)

    def test_output_pin_is_local_until_application(self):
        p = self.context()
        q = ada.argument(p)
        definition = q.introduce("U[]", ("x",), "P[x]")
        self.assertEqual(q.end(), "[:" + definition + "]")
        bare = p.conclude(q, apply=True)
        self.assertEqual(bare, definition)
        p.learn_definition(bare, origin="theorem")
        self.assertIn("U[]", p._fixed_tokens)
        p.proof()
        p = self.context()
        q = ada.argument(p)
        q.introduce("U[]", ("x",), "P[x]")
        q.end()
        rule = p.conclude(q)
        self.assertFalse(ada.contextTokens(rule))
        result = p.conclude(rule)
        self.assertEqual(len(ada.contextTokens(result)), 1)
        self.assertTrue(p.isSaturated())

    def test_search_does_not_invent_an_input(self):
        p = self.context()
        for result in ("[:[P[a]]]", "[:[P[a]][Q[a]]]", "[:[[[]]:[[]]]]", "[:[:[Q[a]]]]"):
            with self.subTest(result=result):
                q = ada.argument(p, auto_declare=False)
                self.assertEqual(q.compute(result), result)
                self.assertNotIn("![u", q())
                self.assertNotIn("![u", q.proof_source())
        q = ada.argument(p)
        self.assertEqual(q.compute("[:[R[a]]]"), ada.N)
        self.assertEqual(q.end(), ada.N)


if __name__ == "__main__":
    unittest.main()
