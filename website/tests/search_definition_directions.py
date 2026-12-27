"""Check both directions of definitions under the v60 S0 restriction."""

from unittest import TestCase, main

from search_separation import ROOT, runtime


class DefinitionDirections(TestCase):
    # The first example uses Principles 1.184 and Sets 2.14–2.16. The second
    # changes every name and introduces a bound witness in the definition.
    examples = (
        ("()∈()", "B, x", "(B)∌(x)", "¬((x)∈(B))",
         "P(), Q(), a, b, if P(a) = Q(b) then (P(a) iff Q(b))"),
        ("Pattern(,), Wrap()", "u, v", "Facet(u,v)",
         "(there exists w such that Pattern(v,w) and u = Wrap(w))",
         "X(), Y(), r, s, if X(r) = Y(s) then (X(r) iff Y(s))"),
    )

    def check(self, editor, lines, recipe=None):
        editor.ada.notebook(printing=False, mode="console")
        cache = editor.DocumentCache()
        cache.search_engine = "leo"
        cache.strict_insertion = cache.saturated_search = True
        cache.badge_bound = cache.badge_injection = 0
        if recipe is not None:
            cache.structure_replay = {"7": recipe}
        numbers = [str(i + 1) for i in range(len(lines))]
        seconds = 3 if recipe is None else 0
        return editor.run_document(lines, numbers, cache=cache, seconds=seconds)["rows"]

    def assert_short_proof(self, editor, lines, limit):
        rows = self.check(editor, lines)
        self.assertEqual(rows[6]["status"], "ok", rows[6].get("message"))
        steps = rows[6]["checkedSteps"]
        self.assertTrue(steps)
        replay = self.check(editor, lines, steps)
        for checked in (rows, replay):
            self.assertTrue(all(r["status"] == "ok" for r in checked))
            self.assertFalse(any(r.get("saturation") for r in checked))
            self.assertEqual(checked[6]["replacementGrade"], (0, 0))
            self.assertLessEqual(max(checked[5]["proofCost"]), limit)
        self.assertEqual(replay[5]["proofCost"], rows[5]["proofCost"])

        # The equation alone cannot justify this recipe.
        lines[2] = "# No rule from equality to equivalence"
        missing = self.check(editor, lines, steps)
        self.assertNotEqual(missing[6]["status"], "ok")

    def test_introduction_and_elimination(self):
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        with runtime(html, kernel="60") as editor:
            for vocabulary, parameters, term, body, rule in self.examples:
                for left, right in ((body, term), (term, body)):
                    # A nested goal can select the implication itself. The
                    # flat goal also needs its consequence under the hypothesis.
                    for claim, limit in ((f"if {left} then {right}", 3),
                                         (f"we have ({left} implies {right})", 2)):
                        with self.subTest(claim=claim):
                            lines = [
                                "Theory Example",
                                f"Formulators {vocabulary}",
                                f"Axiom For any {rule}",
                                f"Introduce {term} = {body}",
                                f"Theorem For any {parameters}, {claim}",
                                "Proof !checking @5", "Prove @5", "QED", "Proof of @5 by @6",
                            ]
                            self.assert_short_proof(editor, lines, limit)


if __name__ == "__main__":
    main()
