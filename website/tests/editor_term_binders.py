"""Run with python3 -B tests/editor_term_binders.py from ADA_Website."""
import unittest

from search_separation import ROOT, run, runtime


INTRO = (
    "Theory Bound expressions",
    "Formulators M(,), Out(,), Q(), B(,,), () is a set",
    "Definition Let {[]∈[]|[]} be such that for any A, F(), we have "
    "({ξ∈A|F(ξ)}) is a set and (for any t, M(t,{ξ∈A|F(ξ)}) iff (M(t,A) and F(t)))",
)


class TermBinders(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        html = (ROOT / "src/editor/ADA_Editor_v133.html").read_text(encoding="utf-8")
        environment = runtime(html)
        cls.engine = environment.__enter__()
        cls.addClassCleanup(environment.__exit__, None, None, None)

    def checked(self, *lines):
        rows = run(self.engine, *INTRO, *lines)
        self.assertEqual(len(rows), len(INTRO) + len(lines))
        for row in rows:
            self.assertEqual(row["status"], "ok", row.get("message"))
        return rows[len(INTRO):]

    def test_definition_and_explicit_introduction(self):
        meet, diff, _, step, _, _ = self.checked(
            "Theorem-Definition Meet(A,B) = {ξ∈A|M(ξ,B)}",
            "Introduce !claim Diff(A,B) = {ξ∈A|Out(B,ξ)}",
            "Proof !checking @5",
            "Introduce Diff(A,B) = {ξ∈A|Out(B,ξ)}",
            "QED",
            "Proof of @5 by @6",
        )
        self.assertIn("{[ξ]∈[A]|[M[ξ][B]]}", meet["value"])
        self.assertIn("{[ξ]∈[A]|[Out[B][ξ]]}", diff["value"])
        self.assertEqual(step["value"], diff["value"])
        self.assertEqual(list(self.engine.ada.contextTokens(meet["value"])), ["Meet[][]"])

    def test_local_references_are_structural(self):
        # Neither the formulator spelling nor a particular binder position
        # is reserved. Two separate terms may reuse the same local name.
        self.checked(
            "Theorem-Definition First(a) = B(u,a,Q(u))",
            "Theorem-Definition Last(a) = B(Q(v),a,v)",
            "Theorem-Definition Two(a) = M({ξ∈a|Q(ξ)},{ξ∈a|Q(ξ)})",
            "Theorem-Definition Local(a) = (for any w, if M(w,a) then Q(w))",
        )

    def test_unknown_terms_and_independent_pins_are_rejected(self):
        for body in (
            "M(a,u)", "M(u,u)", "B(u,u,Q(u))", "{ξ∈a|Q(u)}",
            "{ξ∈a|Unknown(ξ)}", "Missing(u,Q(u))",
            "M({ξ∈a|Q(ξ)},M(ξ,a))",
        ):
            with self.subTest(body=body):
                row = run(self.engine, *INTRO, "Theorem-Definition C(a) = " + body)[-1]
                self.assertEqual(row["status"], "error")
                self.assertIn("not in scope", row["message"])


if __name__ == "__main__":
    unittest.main()
