"""Inference goals in editor and publication proofs. Run with python3 -B tests/inference_order.py."""
from unittest import TestCase, main

from search_separation import ROOT, build_checker, run, runtime, source


class InferenceOrder(TestCase):
    @classmethod
    def setUpClass(cls):
        editor = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = editor.replace(source(editor, "ada-source"), source(editor, "ada-source-v55"), 1)

    def assert_checked(self, lines, rows):
        self.assertEqual(len(lines), len(rows))
        errors = [(line, row.get("message", row["status"])) for line, row in zip(lines, rows)
                  if row["status"] != "ok" or row.get("provisional") or row.get("pending")]
        self.assertEqual(errors, [])

    def checked_replay(self, engine, lines):
        engine.ada.notebook(printing=False, mode="console")
        result = engine.run_document(lines, list(map(str, range(1, len(lines) + 1))), seconds=0)
        self.assert_checked(lines, result["rows"])
        self.assertIn("pythonTheory", result, result.get("pythonTheoryError"))
        exec(result["pythonTheory"], {"__name__": "replay"})
        return result["rows"]

    @staticmethod
    def cited_rule(rule):
        return ["Theory Order", "Formulators a, b, P(), Q(), R(), S()",
                "Axiom " + rule, "Theorem If P(a), Q(a) then R(a), S(a)",
                "Proof !checking @4", "Conclude as in @3", "QED", "Proof of @4 by @5"]

    def test_each_side_can_be_permuted_independently(self):
        with runtime(self.editor) as engine:
            for left in ("P(a), Q(a)", "Q(a), P(a)"):
                for right in ("R(a), S(a)", "S(a), R(a)"):
                    with self.subTest(premises=left, conclusions=right):
                        lines = self.cited_rule(f"If {left} then {right}")
                        self.assert_checked(lines, run(engine, *lines))

    def test_changing_parts_is_not_a_permutation(self):
        with runtime(self.editor) as engine:
            for rule in ("If P(a) then R(a), S(a)",
                         "If P(b), Q(a) then R(a), S(a)",
                         "If P(a), P(a) then R(a), S(a)",
                         "If P(a), Q(a) then R(a)",
                         "If P(a), Q(a) then S(a), S(a)",
                         "If P(a), Q(a) then S(a), R(b)",
                         "If R(a), Q(a) then P(a), S(a)"):
                with self.subTest(rule=rule):
                    rows = run(engine, *self.cited_rule(rule))
                    # The argument is valid on its own. It fails at the link.
                    self.assertEqual(rows[-2]["status"], "ok")
                    self.assertEqual(rows[-1]["status"], "error")
                    self.assertNotEqual(rows[3]["status"], "ok")

    def test_one_renaming_must_work_on_both_sides(self):
        # The premises determine u = y and v = x. The conclusion cannot
        # choose another correspondence just because its order is free.
        with runtime(self.editor) as engine:
            for result, expected in (("S(u), R(v)", "ok"), ("S(v), R(u)", "error")):
                with self.subTest(result=result):
                    rows = run(engine, "Theory Scope", "Formulators P(), Q(), R(), S()",
                               "Axiom For any u, v, if Q(u), P(v) then " + result,
                               "Theorem For any x, y, if P(x), Q(y) then R(x), S(y)",
                               "Proof !checking @4", "Conclude as in @3", "QED", "Proof of @4 by @5")
                    self.assertEqual(rows[-2]["status"], "ok")
                    self.assertEqual(rows[-1]["status"], expected, rows[-1].get("message"))

    def test_subproof_confirmation(self):
        goal = "If P(a), Q(a) then P(a), Q(a)"
        lines = ["Theory Shown", "Formulators a, P(), Q()", "Theorem " + goal,
                 "Proof !checking @3", "Proof", "Assume Q(a), P(a)", "Conclude Q(a), P(a)",
                 "QED !shown " + goal, "QED", "Proof of @3 by @4"]
        with runtime(self.editor) as engine:
            self.assert_checked(lines, run(engine, *lines))
            lines[7] = "QED !shown If P(a), Q(a) then P(a)"
            self.assertEqual(run(engine, *lines)[7]["status"], "error")

    def test_explicit_and_imported_goals(self):
        base = ["Theory Goals", "Formulators a, P(), Q(), R(), S()",
                "Axiom If Q(a), P(a) then S(a), R(a)"]
        goal = "If P(a), Q(a) then R(a), S(a)"
        with runtime(self.editor) as engine:
            for steps in (["Conclude " + goal, "QED"],
                          ["Conclude " + goal + " from @3", "QED"],
                          ["Conclude as in @3", "QED " + goal],
                          ["Conclude as in @3", "QED !shown " + goal]):
                with self.subTest(steps=steps):
                    self.checked_replay(engine, base + ["Proof"] + steps)
            self.checked_replay(engine, base + ["Proof", "Conclude as in @3", "QED",
                                                 "Theorem " + goal, "Proof of @7 by @4"])

    def test_annotated_specialisation(self):
        lines = ["Theory Results", "Formulators a, P(), Q(), R(), S()",
                 "Axiom For any k, if Q(k), P(k) then S(k), R(k)", "Proof"]
        goal = "If P(a), Q(a) then R(a), S(a)"
        with runtime(self.editor) as engine:
            for step in ("Conclude by specialising @3 with a: " + goal,
                         "Conclude that (" + goal + ") by specialising @3 with a"):
                with self.subTest(step=step):
                    rows = self.checked_replay(engine, lines + [step, "QED"])
                    self.assertEqual(rows[-2]["value"], "[[P[a]][Q[a]]:[R[a]][S[a]]]")
                    self.assertEqual(run(engine, *lines, step.replace("S(a)", "R(a)"))[-1]["status"], "error")

    def test_unused_parameter_keeps_an_inference(self):
        lines = ["Theory Empty", "Formulators a, P(), Q()", "Axiom For any y, Q(a), P(a)",
                 "Theorem For any x, P(a), Q(a)", "Proof !checking @4", "Conclude as in @3",
                 "QED", "Proof of @4 by @5"]
        with runtime(self.editor) as engine:
            self.checked_replay(engine, lines)

    def test_application_arguments_keep_their_positions(self):
        goal = "If P(a,b), Q(a) then R(a,b), S(a)"
        with runtime(self.editor) as engine:
            for rule in ("If Q(a), P(b,a) then S(a), R(a,b)",
                         "If Q(a), P(a,b) then S(a), R(b,a)"):
                with self.subTest(rule=rule):
                    rows = run(engine, "Theory Arguments", "Formulators a, b, P(,), Q(), R(,), S()",
                               "Axiom " + rule, "Theorem " + goal, "Proof !checking @4",
                               "Conclude as in @3", "QED", "Proof of @4 by @5")
                    self.assertEqual(rows[-2]["status"], "ok")
                    self.assertEqual(rows[-1]["status"], "error")

    def test_witness_order_and_dependencies_survive_replay(self):
        goal = "For any x, there exists y, z such that P(x,y), Q(x,z)"
        with runtime(self.editor) as engine:
            for proved in ("z, y such that P(x,y), Q(x,z)",
                           "y, z such that Q(x,z), P(x,y)",
                           "v, u such that Q(x,v), P(x,u)"):
                with self.subTest(witnesses=proved):
                    lines = ["Theory Witnesses", "Formulators a, P(,), Q(,)",
                             "Axiom For any x, there exists " + proved,
                             "Theorem " + goal, "Proof !checking @4", "Conclude as in @3",
                             "QED", "Proof of @4 by @5",
                             "Conclude by @4 with a, calling y as p and z as q",
                             "Conclude P(a,p), Q(a,q)"]
                    rows = self.checked_replay(engine, lines)
                    self.assertEqual(rows[-2]["value"], "[p][q][P[a][p]][Q[a][q]]")
            # Two different witnesses cannot both be renamed to u.
            rows = run(engine, "Theory Witnesses", "Formulators P(,), Q(,)",
                       "Axiom For any x, there exists v, u such that Q(x,u), P(x,u)",
                       "Theorem " + goal, "Proof !checking @4", "Conclude as in @3",
                       "QED", "Proof of @4 by @5")
            self.assertEqual(rows[-2]["status"], "ok")
            self.assertEqual(rows[-1]["status"], "error")

    def test_equivalence_requires_both_directions(self):
        goal = "P(a) and Q(a) iff R(a) and S(a)"
        lines = ["Theory Directions", "Formulators a, P(), Q(), R(), S()",
                 "Axiom If Q(a), P(a) then S(a), R(a)", "Axiom If S(a), R(a) then Q(a), P(a)",
                 "Theorem " + goal, "Proof !checking @5", "Conclude as in @4", "Conclude as in @3",
                 "QED !directions " + goal, "Proof of @5 by @6"]
        with runtime(self.editor) as engine:
            self.checked_replay(engine, lines)
            lines[6] = "Conclude as in @3"
            self.assertEqual(run(engine, *lines)[-1]["status"], "error")

    @staticmethod
    def nested_proof(rule, goal):
        return ["Theory Nested", "Formulators a, b, B(), D(), P(), Q(), R(), S(), E(,)",
                "Axiom " + rule, "Theorem " + goal, "Proof !checking @4",
                "Conclude as in @3", "QED", "Proof of @4 by @5"]

    def test_nested_premise_and_result(self):
        stated = "If P(a), Q(a) then R(a), S(a)"
        proved = "If Q(a), P(a) then S(a), R(a)"
        with runtime(self.editor) as engine:
            # The nested premise must be used in reverse. The caller supplies
            # the stated order, while the established rule needs the other.
            premise = self.nested_proof(f"If ({proved}) then B(a)", f"If ({stated}) then B(a)")
            self.checked_replay(engine, premise + ["Axiom " + stated, "Conclude by @4: B(a)"])
            # The result must be available in its stated order for a later
            # application, with both output positions preserved.
            result = self.nested_proof(f"If B(a) then ({proved})", f"If B(a) then ({stated})")
            rows = self.checked_replay(engine, result + [
                "Axiom B(a)", "Conclude by @4: " + stated, "Axiom P(a)", "Axiom Q(a)",
                "Conclude by @10: R(a), S(a)"])
            self.assertEqual(rows[-1]["value"], "[R[a]][S[a]]")

    def test_deep_mixed_permutations(self):
        goal = ("If (if (if P(a), Q(a) then R(a), S(a)), D(a) then B(a)) "
                "then (if B(a), D(a) then (if P(a), Q(a) then R(a), S(a)))")
        proved = ("If (if D(a), (if Q(a), P(a) then S(a), R(a)) then B(a)) "
                  "then (if D(a), B(a) then (if Q(a), P(a) then S(a), R(a)))")
        with runtime(self.editor) as engine:
            self.checked_replay(engine, self.nested_proof(proved, goal))
            for altered in (proved.replace("Q(a), P(a)", "Q(a)", 1),
                            proved.replace("S(a), R(a)))", "S(a), R(b)))"),
                            proved.replace("Q(a), P(a) then S(a), R(a)",
                                           "Q(a), R(a) then S(a), P(a)", 1)):
                with self.subTest(altered=altered):
                    rows = run(engine, *self.nested_proof(altered, goal))
                    self.assertEqual(rows[-2]["status"], "ok")
                    self.assertEqual(rows[-1]["status"], "error")

    def test_nested_binders_share_the_outer_correspondence(self):
        goal = ("For any x, y, if B(x), "
                "(for any z, if E(x,z), E(z,y) then E(x,y), D(z)) then P(y)")
        proved = ("For any v, u, if "
                  "(for any w, if E(w,v), E(u,w) then D(w), E(u,v)), B(u) then P(v)")
        with runtime(self.editor) as engine:
            self.checked_replay(engine, self.nested_proof(proved, goal) + [
                "Axiom B(a)", "Axiom For any k, if E(a,k), E(k,b) then E(a,b), D(k)",
                "Conclude by @4 with a, b: P(b)"])
            # B and P determine u = x, v = y. A local binder cannot take
            # either role, and the inner rule cannot reverse their assignment.
            for altered in (proved.replace("D(w)", "D(u)"),
                            proved.replace("E(w,v), E(u,w)", "E(w,u), E(v,w)")
                                  .replace("E(u,v)", "E(v,u)")):
                with self.subTest(altered=altered):
                    rows = run(engine, *self.nested_proof(altered, goal))
                    self.assertEqual(rows[-2]["status"], "ok")
                    self.assertEqual(rows[-1]["status"], "error")

    def test_sibling_scopes_remain_separate(self):
        goal = ("If (for any x, if P(x), Q(x) then R(x)), "
                "(for any x, if R(x), S(x) then B(x)) then D(a)")
        rule = ("If (for any z, if S(z), R(z) then B(z)), "
                "(for any u, if Q(u), P(u) then R(u)) then D(a)")
        with runtime(self.editor) as engine:
            self.checked_replay(engine, self.nested_proof(rule, goal))
            # The two rules together still mention the same predicates.
            # Swapping one premise across their scopes changes both rules.
            crossed = rule.replace("S(z)", "Q(z)").replace("Q(u)", "S(u)")
            self.assertEqual(run(engine, *self.nested_proof(crossed, goal))[-1]["status"], "error")

    def test_nested_witness_replay(self):
        goal = ("For any x, if (for any z, if P(z), Q(z) then there exists w such that "
                "E(z,w), S(w)) then there exists y such that E(x,y), B(y)")
        rule = ("For any u, if (for any y, if Q(y), P(y) then there exists z such that "
                "S(z), E(y,z)) then there exists w such that B(w), E(u,w)")
        for version in build_checker.KERNELS:
            with self.subTest(version=version), runtime(self.publication(version)) as engine:
                rows = self.checked_replay(engine, self.nested_proof(rule, goal))
                # Imported raw [ADA] uses explicit declarations. In v53/54
                # replay must not freshen already fresh names a second time.
                ada = engine.ada
                arg = ada.argument(theme="theory", auto_declare=False)
                arg.assume(rows[1]["value"])
                given = arg.assume(rows[2]["value"])
                wanted = ada.exp(rows[3]["value"])
                self.assertTrue(engine._derive_order(arg, given, wanted))
                code = engine._python_steps(arg, 0, target="theory")
                replay = ada.argument(theme="theory", auto_declare=False)
                exec(code, {"ada": ada, "theory": replay})
                replay.restate(wanted)

    @staticmethod
    def publication(version):
        _, bundle, _ = build_checker.engine_parts(build_checker.EDITOR, version)
        return "".join(f'<script id="{tag}">{bundle["sources"][module]}</script>'
                       for tag, module in (("ada-source", "ada.py"),
                                           ("language-source", "ada_editor_engine.py")))

    def test_template_arguments_and_result_selectors_follow_the_theorem(self):
        # The proof binds the unary input first, the theorem binds it last.
        # Both the argument list and the returned components expose the
        # theorem's order even when the proof establishes another ordering.
        lines = ["Theory Citation", "Formulators a, b, P(), Q()",
                 "Theorem For any x, y, F(), if F(x), Q(y) then F(x), Q(y)",
                 "Proof !checking @3", "Proof", "Assume F(), y, x, Q(y), F(x)",
                 "Conclude Q(y), F(x)", "QED", "QED", "Proof of @3 by @4",
                 "Axiom P(a)", "Axiom Q(b)", "Conclude by @3 with a, b, P()",
                 "Conclude as in @13#1", "Conclude as in @13#2"]
        for version in ("editor", *build_checker.KERNELS):
            html = self.editor if version == "editor" else self.publication(version)
            with self.subTest(version=version), runtime(html) as engine:
                rows = self.checked_replay(engine, lines)
                self.assertEqual([r["value"] for r in rows[-3:]],
                                 ["[P[a]][Q[b]]", "[P[a]]", "[Q[b]]"])


if __name__ == "__main__":
    main()
