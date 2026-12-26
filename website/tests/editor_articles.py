"""Optional English articles in declared notation. Run with python3 -B tests/editor_articles.py."""
from unittest import TestCase, main

from search_separation import ROOT, build_checker, run, runtime, source


class Articles(TestCase):
    @classmethod
    def setUpClass(cls):
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = html.replace(source(html, "ada-source"), source(html, "ada-source-v57"), 1)
        _, bundle, _ = build_checker.engine_parts(build_checker.EDITOR, "57")
        cls.publication = "".join(f'<script id="{tag}">{bundle["sources"][module]}</script>'
                                  for tag, module in (("ada-source", "ada.py"),
                                                      ("language-source", "ada_editor_engine.py")))

    def test_articles_only_change_fixed_words(self):
        with runtime(self.editor) as e:
            refs = e._LineRefs()
            refs.bind(("a", "b", "P[]", "group []", "[] is group", "[] is a set",
                       "[] is member of []", "[] is an element of []", "the image of []"))
            for phrase, standard in (
                ("a is a group", "a is group"), ("(a) is the group", "(a) is group"),
                ("x is set", "x is a set"), ("x is the set", "x is a set"),
                ("the group G", "group G"), ("P(the a)", "P(a)"), ("P(the group a)", "P(group a)"),
                ("P(image of a)", "P(the image of a)"),
                ("a is an element of a", "a is element of a"),
                ("a is a member of b", "a is member of b"),
                ("For any x, if x is a group then P(x)", "For any x, if x is group then P(x)"),
                ("a is a group holds and P(a)", "a is group and P(a)"),
            ):
                with self.subTest(phrase=phrase):
                    self.assertEqual(e._statement(phrase, refs), e._statement(standard, refs))
            for phrase, literal in (("a", "[a]"), ("P(a)", "[P[a]]"), ("an", "[an]"),
                                    ("[a is a group]", "[a is a group]"),
                                    ("[P[the group a]]", "[P[the group a]]"),
                                    ("a groupoid", "[a groupoid]")):
                self.assertEqual(e._statement(phrase, refs), literal)
            self.assertEqual(e._statement("() is a group, () is group", refs, notation=True),
                             "[[] is a group][[] is group]")

    def test_exact_names_aliases_and_ambiguity(self):
        with runtime(self.editor) as e:
            refs = e._LineRefs()
            refs.bind(("a", "[] is a group", "[] is group", "the group a", "group []"))
            self.assertEqual(e._statement("a is a group", refs), "[[a] is a group]")
            self.assertEqual(e._statement("a is group", refs), "[[a] is group]")
            self.assertEqual(e._statement("the group a", refs), "[the group a]")
            with self.assertRaisesRegex(ValueError, "More than one"):
                e._statement("a is the group", refs)
            local = e._LineRefs()
            local.aliases = {"[] is group": "[] is group′"}
            local.bind(("a", "[] is group′"))
            self.assertEqual(e._statement("a is a group", local), "[[a] is group′]")

    def test_editor_and_publication_replay(self):
        lines = ["Theory Articles", "Formulators a, P(), () is group, group ()",
                 "Axiom For any x, if x is a group then P(x)",
                 "Theorem If a is group then P(a)", "Proof !checking @4",
                 "Assume a is the group", "Conclude by @3 with a: P(a)",
                 "QED", "Proof of @4 by @5",
                 "Theorem If P(the group a) then P(group a)", "Proof !checking @10",
                 "Assume P(group a)", "Conclude P(the group a)", "QED", "Proof of @10 by @11"]
        for name, html in (("editor", self.editor), ("publication", self.publication)):
            with self.subTest(name=name), runtime(html) as e:
                e.ada.notebook(printing=False, mode="console")
                result = e.run_document(lines, list(map(str, range(1, len(lines)+1))), seconds=0)
                for line, row in zip(lines, result["rows"]):
                    self.assertEqual(row["status"], "ok", (line, row.get("message")))
                self.assertNotIn("is a group", result["pythonTheory"])
                self.assertNotIn("is the group", result["pythonTheory"])
                exec(result["pythonTheory"], {"__name__": "replay"})
                self.assertEqual(run(e, *lines[:2], "Conclude a is a group")[-1]["status"], "error")


if __name__ == "__main__":
    main()
