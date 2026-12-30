"""Run with python3 -B tests/editor_holds.py from ADA_Website."""
from unittest import TestCase, main

from search_separation import ROOT, build_checker, run, runtime, source


class Holds(TestCase):
    @classmethod
    def setUpClass(cls):
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.html = html.replace(source(html, "ada-source"), source(html, "ada-source-v57"), 1)

    def test_optional_word_at_assertion_boundaries(self):
        with runtime(self.html) as engine:
            refs = engine._LineRefs()
            refs.bind(("a", "b", "P[]", "Q[]", "[] is valid", "[] is in []"))
            for text in (
                "If P(a) holds then Q(a) holds", "If P(a) holds, then Q(a)",
                "If we are given P(x) holds then P(x) holds",
                "For any x, if P(x) holds then for some y we have Q(y) holds",
                "There exists x such that P(x) holds", "For any x, P(x) holds",
                "If (if P(a) holds then Q(a)) holds then Q(a) holds",
                "P(a) holds and Q(b) holds", "P(a) holds, Q(a) holds",
                "P(a) holds or Q(b) holds", "(P(a) holds) is false",
                "It is false that P(a) holds", "P(a) is false holds",
                "(P(a) and Q(b)) holds", "P(a) holds iff Q(b) holds",
                "P(a) holds implies Q(a) holds", "P(a) holds -> Q(a) holds",
                "a = b holds", "a is valid holds", "a is in b holds", "true holds",
            ):
                with self.subTest(text=text):
                    self.assertEqual(engine._statement(text, refs),
                                     engine._statement(text.replace(" holds", ""), refs))
            self.assertEqual(engine._statement("P(a)  HOLDS", refs), "[P[a]]")

    def test_literal_names_and_raw_brackets(self):
        with runtime(self.html) as engine:
            refs = engine._LineRefs()
            refs.bind(("a", "b", "P[]", "Holds[]", "[] holds", "Z[] holds",
                       "[] property holds", "[] holds in []", "The rule holds"))
            for text, value in (("a holds", "[[a] holds]"), ("Holds(a)", "[Holds[a]]"),
                                ("Z(a) holds", "[Z[a] holds]"),
                                ("a holds in b", "[[a] holds in [b]]"),
                                ("a property holds", "[[a] property holds]"),
                                ("The rule holds", "[The rule holds]"),
                                ("[P[a] holds]", "[P[a] holds]")):
                with self.subTest(text=text):
                    self.assertEqual(engine._statement(text, refs), value)
            self.assertEqual(engine._statement("() holds, Holds()", {}, notation=True),
                             "[[] holds][Holds[]]")

    def test_editor_and_publication_replay(self):
        lines = ["Theory Assertion", "Formulators a, P(), Q()",
                 "Axiom For any x, if P(x) holds then Q(x)",
                 "Theorem If P(a) then Q(a) holds", "Proof !checking @4",
                 "Assume P(a) holds", "Conclude by @3 with a: Q(a) holds",
                 "QED", "Proof of @4 by @5"]
        _, bundle, _ = build_checker.engine_parts(build_checker.EDITOR, "57")
        published = "".join(f'<script id="{tag}">{bundle["sources"][module]}</script>'
                            for tag, module in (("ada-source", "ada.py"),
                                                ("language-source", "ada_editor_engine.py")))
        for name, html in (("editor", self.html), ("publication", published)):
            with self.subTest(name=name), runtime(html) as engine:
                engine.ada.notebook(printing=False, mode="console")
                result = engine.run_document(lines, list("123456789"), seconds=0)
                for line, row in zip(lines, result["rows"]):
                    self.assertEqual(row["status"], "ok", (line, row.get("message")))
                exec(result["pythonTheory"], {"__name__": "replay"})
                # Optional wording must not supply missing evidence.
                self.assertEqual(run(engine, *lines[:2], "Conclude Q(a) holds")[-1]["status"], "error")


if __name__ == "__main__":
    main()
