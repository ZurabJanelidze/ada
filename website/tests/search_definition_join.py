"""Check the structural search for consequences of definitions."""

from unittest import TestCase, main
from unittest.mock import patch

from search_separation import ROOT, runtime


class DefinitionJoin(TestCase):
    def test_multiple_outputs_under_renaming(self):
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        with runtime(html, kernel="60") as e:
            import ada_search as engine

            for f, g, h in [("Recognized", "Mark", "Square"), ("C", "D", "E")]:
                with self.subTest(symbol=f):
                    body = f"there exists r such that {g}(r) and u = {h}(r)"
                    lines = [
                        "Theory Example",
                        f"Formulators {g}(), {h}()",
                        "Axiom For any U(), V(), a, b, if U(a) = V(b) then (U(a) iff V(b))",
                        f"Introduce {f}(u) = ({body})",
                        f"Theorem For any u, we have ({f}(u) iff ({body}))",
                        "Proof !checking @5",
                        "Prove @5",
                        "QED",
                        "Proof of @5 by @6",
                    ]
                    numbers = [str(i + 1) for i in range(len(lines))]
                    cache = e.DocumentCache()
                    cache.search_engine = "leo"
                    cache.strict_insertion = cache.saturated_search = True
                    cache.badge_injection = 1
                    with patch.object(
                        engine, "_definition_join_proposals", wraps=engine._definition_join_proposals
                    ) as join:
                        rows = e.run_document(lines, numbers, seconds=3, cache=cache)["rows"]
                    self.assertTrue(join.called)
                    self.assertEqual(rows[5]["proofCost"], [2, 2])
                    self.assertTrue(all(r["status"] == "ok" for r in rows))
                    # Replay the engine's real operations with search disabled.
                    replay = e.DocumentCache()
                    replay.strict_insertion = True
                    replay.structure_replay = {"7": rows[6]["checkedSteps"]}
                    verified = e.run_document(lines, numbers, seconds=0, cache=replay)["rows"]
                    self.assertEqual(verified[5]["proofCost"], [2, 2])
                    self.assertFalse(any(r.get("saturation") for r in verified))
                    # Without the available rule, the selected operations
                    # cannot be justified by the same definition alone.
                    lines[2] = "# No rule supplying the two conclusions"
                    missing = e.run_document(lines, numbers, seconds=0, cache=replay)["rows"]
                    self.assertNotEqual(missing[6]["status"], "ok")


if __name__ == "__main__":
    main()
