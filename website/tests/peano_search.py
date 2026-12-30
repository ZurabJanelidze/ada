"""Regression checks for the optional search in the built editor.

Run from ADA_Website with python3 -B tests/peano_search.py.
"""
import unittest
from search_separation import ROOT, run, runtime


BASE = (
    "Theory Arithmetic",
    "Formulators N(), Zero, Succ(), Plus(,), Times(,)",
    "Axiom N(Zero)",
    "Axiom For any n, if N(n) then N(Succ(n))",
    "Axiom For any a, if N(a) then Plus(a,Zero) = a",
    "Axiom For any a, b, if N(a), N(b) then Plus(a,Succ(b)) = Succ(Plus(a,b))",
    "Axiom For any P(), if P(Zero), (for any n, if N(n), P(n) then P(Succ(n))) "
    "then (for any n, if N(n) then P(n))",
)
CLAIM = "Theorem For any index, if N(index) then Plus(Zero,index) = index"


class PeanoSearch(unittest.TestCase):
    def setUp(self):
        self.html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")

    def test_induction_uses_visible_rules(self):
        with runtime(self.html) as editor:
            rows = run(editor, *BASE, CLAIM, "Prove @8", seconds=3)
            self.assertTrue(all(r["status"] == "ok" for r in rows), rows[-1])
            self.assertIn("Higher-order rule matching", rows[-1]["economy"]["strategy"])
            self.assertNotEqual(run(editor, *BASE, CLAIM, "Prove @8")[-1]["status"], "ok")
            for i in (4, 5, 6):
                # Drop the base equation, successor equation or induction rule.
                with self.subTest(omitted=BASE[i]):
                    prefix = BASE[:i] + BASE[i+1:]
                    rows = run(editor, *prefix, CLAIM, "Prove @7", seconds=0.5)
                    self.assertTrue(all(r["status"] == "ok" for r in rows[:-2]))
                    self.assertNotEqual(rows[-1]["status"], "ok")

    def test_automatic_search_has_no_manuscript_profiles(self):
        # Inspect what the browser actually runs, including the previous
        # Ordinals and both Peano Arithmetic data sets.
        code = self.html.split('<script id="search-source"', 1)[1].split(">", 1)[1].split("</script>", 1)[0]
        self.assertEqual(code, (ROOT / "src/search/ada_search.py").read_text(encoding="utf-8"))
        for marker in ("_O8_HINTS", "_P9_HINTS", "_P9_FINITE", "_profile_search",
                       "Learned term and subgoal search", "_p9_profiles", "_o8_profiles"):
            self.assertNotIn(marker, code)
        import ast
        # A bundled corpus must not silently reappear as a large encoded string.
        tree = ast.parse(code)
        self.assertFalse(any(isinstance(n, ast.Constant) and isinstance(n.value, (bytes, str))
                             and len(n.value) > 8192 for n in ast.walk(tree)))
        self.assertFalse(any(isinstance(n, ast.Import) and any(m.name in ("zlib", "base64")
                             for m in n.names) for n in ast.walk(tree)))

    def test_proof_cache_is_for_inspection_only(self):
        from unittest.mock import patch
        with runtime(self.html) as editor:
            import ada_search
            ada = editor.ada
            ada.notebook(printing=False, mode="console")
            a = ada.argument()
            a.assume("P[]", "Q[]", "a")
            a.assume("P[a]")
            a.assume("[x][P[x]]:[Q[x]]")
            goal = ada.exp("[Q[a]]")
            cache = editor.DocumentCache()

            def attempt(seconds, inspector=False):
                report = editor._DocumentBudget(None)
                report.memory = cache
                cache.inspect_expression = inspector
                row = {}
                value = editor._search_goal(a._branch(), goal, (), row, seconds, "1",
                                            report, False, None, True)
                return value, row.get("reusedProof", False)

            self.assertEqual(attempt(2), (goal, False))
            self.assertTrue(cache.recipes)
            with patch.object(ada_search, "propose", return_value=None) as search:
                self.assertEqual(attempt(2), (None, False))
                self.assertEqual(search.call_count, 1)
                self.assertEqual(attempt(0, True), (goal, True))
                self.assertEqual(attempt(2, True), (None, False))

    def test_automatic_goal_never_copies_a_previous_proof(self):
        from unittest.mock import patch
        with runtime(self.html) as editor:
            commands = [
                "Theory Test", "Formulators P(), Q(), a", "Axiom P(a)",
                "Axiom for any x, if P(x) then Q(x)", "Theorem Q(a)",
                "Proof !checking @5", "Prove @5", "QED", "Proof of @5 by @6",
                "Theorem Q(a)", "Proof !checking @10", "Prove @10", "QED",
                "Proof of @10 by @11",
            ]
            with patch.object(editor, "_existing_proof", wraps=editor._existing_proof) as lookup:
                rows = run(editor, *commands, seconds=2)
                self.assertEqual(lookup.call_count, 0)
                self.assertTrue(all(x["status"] == "ok" for x in rows), rows[-1])
                self.assertEqual(rows[11].get("proofMode"), "computed")
                self.assertTrue(all("Prove @5" not in cmd for cmd in rows[11]["proofLines"]))
                run(editor, *commands[:3], "Prove @3", seconds=2)
                self.assertEqual(lookup.call_count, 1)


if __name__ == "__main__":
    unittest.main(verbosity=2)
