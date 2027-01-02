"""Offline build and proof-boundary checks. Run with python3 -B tests/search_separation.py."""
from contextlib import contextmanager
from hashlib import sha256
import importlib
import json
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "tools"))
import build_checker

VERIFICATION = (
    "public/assets/reader-model.js", "public/assets/publication-checker.js",
    "public/assets/python-export.js", "public/assets/checker-version.js",
    "public/assets/python-export-v54.js", "public/assets/python-export-v55.js",
    "public/assets/python-export-v57.js", "public/assets/python-export-v58.js",
    "public/assets/python-export-v59.js", "public/assets/python-export-v60.js", "public/assets/python-export-v61.js", "public/assets/python-export-v62.js", "public/assets/python-export-v63.js", "public/assets/python-export-v64.js", "public/assets/python-export-v65.js",
    "worker/checker.json", "worker/runtime.json", "worker/kernel-sources.json", "worker/declarations.mjs",
)


def source(html, tag):
    return html.split(f'<script id="{tag}"', 1)[1].split(">", 1)[1].split("</script>", 1)[0]


@contextmanager
def runtime(html, *, kernel='53'):
    """Load the exact bundled Python under fresh module identities."""
    ada_tag = "ada-source" if kernel == "53" else "ada-source-v" + kernel
    with tempfile.TemporaryDirectory() as folder:
        for name, tag in (("ada", ada_tag), ("ADA_Boolean", "boolean-source"),
                          ("ada_editor_engine", "language-source"), ("ada_search", "search-source"),
                          ("ada_anna", "anna-source"), ("ada_cole", "cole-source"), ("ada_lisa", "lisa-source"),
                          ("ada_jake", "jake-source"), ("ada_iris", "iris-source"),
                          ("ada_tess", "tess-source"), ("ada_saturation", "saturation-source"),
                          ("ada_milo", "milo-source"),
                          ("ada_milo_catalogue", "milo-catalogue"), ("ada_cooperate", "cooperate-source")):
            if f'<script id="{tag}"' in html:
                (Path(folder) / (name + ".py")).write_text(source(html, tag), encoding="utf-8")
        with patch.dict(sys.modules), patch.object(sys, "path", [folder] + sys.path):
            for name in ("ada", "ADA_Boolean", "ada_editor_engine", "ada_search", "ada_anna", "ada_cole",
                         "ada_lisa", "ada_jake", "ada_iris", "ada_tess", "ada_saturation", "ada_milo", "ada_milo_catalogue", "ada_cooperate"):
                sys.modules.pop(name, None)
            yield importlib.import_module("ada_editor_engine")


def run(engine, *lines, seconds=0):
    engine.ada.notebook(printing=False, mode="console")
    return engine.run_document(list(lines), [str(i+1) for i in range(len(lines))], seconds=seconds)["rows"]


class Boundaries(unittest.TestCase):
    def test_search_refresh_requires_intact_section_dispatch(self):
        import build_search

        page = (ROOT / 'public/editor/index.html').read_text()
        with tempfile.TemporaryDirectory() as folder:
            site = Path(folder)
            target = site / 'public/editor/index.html'
            target.parent.mkdir(parents=True)
            with patch.object(build_search, 'SEARCH', site / 'src/search/ada_search.py'):
                for marker in ('section = _section_search(A, request', 'recipe and _replay_proposal(A',
                               '<script id="search-source"'):
                    with self.subTest(marker=marker):
                        self.assertEqual(page.count(marker), 1)
                        broken = page.replace(marker, 'incomplete')
                        target.write_text(broken)
                        with self.assertRaisesRegex(ValueError, 'Rebuild the editor'):
                            build_search.refresh_search()
                        self.assertEqual(target.read_text(), broken)

    def test_search_release(self):
        # Reproduce the actual release build, with no changes in the working tree.
        with tempfile.TemporaryDirectory() as folder:
            site = Path(folder)
            for name in ("tools", "src"):
                shutil.copytree(ROOT / name, site / name, ignore=shutil.ignore_patterns("__pycache__"))
            (site / "worker").mkdir()
            for name in ("index.mjs", "proof-origins.mjs", "milo-model.mjs", "extend.mjs"):
                shutil.copyfile(ROOT / "worker" / name, site / "worker" / name)
            assets = site / "public/assets"
            assets.mkdir(parents=True)
            (assets / "portraits").mkdir()
            for name in ("ada-logo.png", "wordmark.css", "proof-badge.js", "proof-badge.css",
                         "milo-storage.js", "portraits/ada.webp", "katex.js", "site.css",
                         "ada-theme.css", "ada-streams.js", "ada-face.js", "ada-hands.js",
                         "ada-gem.js", "ada-motion.js", "colon-fit.js", "colon-fit.css",
                         "argument-chart.css", "argument-chart.js", "argument-complexity.js"):
                shutil.copyfile(ROOT / "public/assets" / name, assets / name)

            def build():
                subprocess.run([sys.executable, "-B", "tools/build_editor.py"], cwd=site,
                               check=True, stdout=subprocess.DEVNULL)
                files = {name:sha256((site / name).read_bytes()).hexdigest() for name in VERIFICATION}
                version = json.loads((site / "worker/checker.json").read_text())["version"]
                expected = sha256(b"".join((site / f).read_bytes() for f in VERIFICATION[:2])).hexdigest()
                self.assertEqual(expected, version)
                versions = json.loads((site / "worker/checker.json").read_text())["kernels"]
                self.assertEqual(versions["53"], version)
                self.assertEqual(set(versions), {"53", "54", "55", "57", "58", "59", "60", "61", "62", "63", "64", "65"})
                self.assertEqual(len(set(versions.values())), len(versions))
                sources = json.loads((site / "worker/kernel-sources.json").read_text())
                for k in ("54", "55", "57", "58", "59", "60", "61", "62", "63", "64", "65"):
                    worker = (assets / f"python-export-v{k}.js").read_bytes()
                    digest = sha256((assets / "reader-model.js").read_bytes() + worker).hexdigest()
                    self.assertEqual(versions[k], digest)
                    self.assertEqual(sources[k], (site / f"src/editor/ada_v{k}.py").read_text())
                return files, source((site / "public/editor/index.html").read_text(), "search-source")

            initial, solver = build()
            path = site / "src/search/ada_search.py"
            self.assertEqual(path.read_text(), solver)
            path.write_text(solver + '\nraise AssertionError("Search must never load in verification")\n')
            subprocess.run([sys.executable, "-B", "tools/build_search.py"], cwd=site,
                           check=True, stdout=subprocess.DEVNULL)
            self.assertEqual(initial, {f:sha256((site / f).read_bytes()).hexdigest() for f in VERIFICATION})
            interactive = (site / "public/editor/index.html").read_bytes()
            updated, changed = build()
            self.assertEqual(interactive, (site / "public/editor/index.html").read_bytes())
            self.assertNotEqual(changed, solver)
            self.assertEqual(path.read_text(), changed)
            self.assertEqual(initial, updated)
            self.assertEqual((site / "worker/checker.json").read_bytes(), (ROOT / "worker/checker.json").read_bytes())
            for name in VERIFICATION:
                self.assertNotIn(b'ada_search.py', (site / name).read_bytes())
                self.assertNotIn(b'ada_anna.py', (site / name).read_bytes())
                self.assertNotIn(b'ada_cole.py', (site / name).read_bytes())
                self.assertNotIn(b'ada_lisa.py', (site / name).read_bytes())
                self.assertNotIn(b'ada_jake.py', (site / name).read_bytes())
                self.assertNotIn(b'ada_iris.py', (site / name).read_bytes())
                self.assertNotIn(b'ada_tess.py', (site / name).read_bytes())
                self.assertNotIn(b'ada_saturation.py', (site / name).read_bytes())
                self.assertNotIn(b'ada_cooperate.py', (site / name).read_bytes())
                self.assertNotIn(b'ada_milo', (site / name).read_bytes())
            with self.assertRaises(ValueError):
                build_checker.engine_parts(site / "public/editor/index.html")

            # A change in what counts as a complete verification MUST change the version.
            checker = site / 'tools/build_checker.py'
            text = checker.read_text()
            self.assertIn("const complete=unfinished===false", text)
            checker.write_text(text.replace("const complete=unfinished===false", "const complete=false&&unfinished===false"))
            altered, _ = build()
            self.assertNotEqual(altered["worker/checker.json"], initial["worker/checker.json"])

    def test_core_only_build(self):
        html = (ROOT / 'public/editor/index.html').read_text()
        for tag in ('boolean-source', 'boolean-package'):
            self.assertNotIn(f'id="{tag}"', html)
        worker, runtime, _ = build_checker.engine_parts(build_checker.EDITOR)
        self.assertEqual(set(runtime['sources']), {'ada.py', 'ada_editor_engine.py'})
        self.assertEqual(set(json.loads((ROOT / 'worker/runtime.json').read_text())), {'ada.py'})
        for code in (worker, runtime['sources']['ada_editor_engine.py'], source(html, 'language-source')):
            self.assertNotIn('ADA_Boolean', code)
            self.assertNotIn('_boolean_proof', code)
            self.assertNotIn('boolean.theory', code)
            self.assertNotIn('B.theory', code)

    def test_zero_search_and_explicit_proofs(self):
        for editor in (build_checker.EDITOR, ROOT / "public/editor/index.html"):
            with self.subTest(editor=editor.name), runtime(editor.read_text()) as e:
                def blocked(*args, **kwargs):
                    raise AssertionError("Verification called a proof search entry point")
                e._guided_compute = e._direct_choice = e._boolean_proof = e._compute = blocked
                e.ada.argument.compute = e.ada.argument._try_learned = blocked
                e.ada._ProofSearch.statement = blocked
                base = ("Theory X", "Axiom For any x, x = x", "Formulators a")
                self.assertEqual(run(e, *base, "Conclude by @2 with a: a = a")[-1]["status"], "ok")
                self.assertNotEqual(run(e, *base, "Prove a = a")[-1]["status"], "ok")
                claim = ("Theory X", "Theorem For any x, x = x")
                self.assertNotEqual(run(e, *claim, "Prove @2")[-1]["status"], "ok")
                rows = run(e, *claim, "Proof", "Assume x", "Proof", "Let F() be such that F(x)",
                           "Conclude F(x)", "QED", "QED", "Prove @2")
                self.assertTrue(all(r["status"] == "ok" for r in rows))
                self.assertNotIn("ada_search", sys.modules)
                self.assertNotIn("ada_anna", sys.modules)
                self.assertNotIn("ada_cole", sys.modules)
                self.assertNotIn("ada_lisa", sys.modules)
                self.assertNotIn("ada_jake", sys.modules)
                self.assertNotIn("ada_iris", sys.modules)
                self.assertNotIn("ada_tess", sys.modules)
                self.assertNotIn("ada_saturation", sys.modules)

    def test_fitch_cost_and_selection(self):
        with runtime((ROOT / "public/editor/index.html").read_text()):
            solver = importlib.import_module("ada_search")
            step = ["apply", "law", [], []]
            def block(*children):
                return ["argument", list(children), None]

            first = [block(["assume", "P"], step, block(step), ["restate", "P"])]
            deep = [block(block(block(block(step))))]
            self.assertEqual(solver.cost(first), (2, 3))
            self.assertEqual(solver.cost([step, block(step, block(step))]), (3, 4))
            self.assertEqual(solver.cost([block(["assume", "P"], ["restate", "P"])]), (0, 0))
            # Fewer deductions take precedence, even at greater total depth.
            row = {}
            self.assertIs(solver._record(row, first, deep), deep)
            self.assertEqual(row["economy"]["selected_depth"], 4)
            self.assertIs(solver._record(row, deep, [step])[0], step)
            self.assertEqual(row["economy"]["route"], "reuse")
            self.assertIs(solver._record(row, first, list(first)), first)
            self.assertEqual(row["economy"]["route"], "direct")

    def test_search_compares_local_and_earlier_evidence(self):
        with runtime((ROOT / "public/editor/index.html").read_text()) as e:
            witness = "Theorem For any a, X(), if X(a) then for some x we have X(x)"
            target = "Theorem For any a, X(), if X(a) then (there exists x such that X(x))"
            alone = run(e, "Theory X", target, "Prove @2", seconds=2)[-1]["economy"]
            rows = run(e, "Theory X", witness, "Prove @2", target, "Prove @4", seconds=2)
            self.assertTrue(all(r["status"] == "ok" for r in rows))
            self.assertIsNone(alone["reuse_count"])
            decision = rows[-1]["economy"]
            self.assertEqual((decision["direct_count"], decision["direct_depth"]), (2, 4))
            self.assertEqual((alone["selected_count"], alone["selected_depth"]), (2, 4))
            self.assertEqual((decision["selected_count"], decision["selected_depth"]), (1, 2))
            self.assertEqual(decision["route"], "reuse")
            self.assertEqual(rows[2]["economy"]["route"], "direct")

    def test_relational_search_uses_only_the_available_direction(self):
        with runtime((ROOT / "public/editor/index.html").read_text()) as e:
            base = ("Theory Walks", "Formulators Step(,), Path(,)",
                    "Axiom For any x, y, if Step(x,y) then Path(x,y)",
                    "Axiom For any x, y, z, if Path(x,y), Path(y,z) then Path(x,z)")
            claim = "Theorem For any a, b, c, if Step(a,b), Step(b,c) then "
            goal = (*base, claim + "Path(a,c)", "Prove @5")
            rows = run(e, *goal, seconds=2)
            self.assertTrue(all(r["status"] == "ok" for r in rows))
            self.assertEqual(rows[-1]["economy"]["selected_count"], 3)
            self.assertNotEqual(run(e, *goal, seconds=0)[-1]["status"], "ok")
            reverse = run(e, *base, claim + "Path(c,a)", "Prove @5", seconds=0.5)
            self.assertNotEqual(reverse[-1]["status"], "ok")

    def test_map_search_retains_laws_with_fresh_bound_names(self):
        with runtime((ROOT / "public/editor/index.html").read_text()) as e:
            solver = importlib.import_module("ada_search")
            def law(suffix):
                f, a, b = (v + suffix for v in "fAB")
                fact = f"[Fun[{f}][{a}][{b}]]"
                return e.ada.exp(f"[{f}][{a}][{b}]" + fact * 8 + ":" + fact)

            # The length of a name depends on earlier paragraphs. Keep the
            # original expression available for replay, with a hard upper bound.
            short, fresh, oversized = (law(s) for s in ("", "'" * 24 + "348", "'" * 120))
            self.assertGreater(len(fresh), 840)
            pins = frozenset({"Fun[][][]"})
            for original in (short, fresh):
                kind, record = solver._ev_parse(original, pins)
                self.assertEqual(kind, "ordinary")
                self.assertEqual(record[0], original)
            self.assertIsNone(solver._ev_parse(oversized, pins))

    def test_automatic_search_does_not_recognise_manuscript_vocabulary(self):
        import ast
        import re
        solver = source((ROOT / "public/editor/index.html").read_text(), "search-source")
        # Schematic rules may bind arbitrary variables. No theorem library
        # may enable a tactic by the spelling of its fixed symbols.
        vocabulary = set("""
            Atom M Sub Pair Power Empty One Big Sep Join Meet Diff Russell Avoids
            Op Rel Fun Comp Functional Fibre Copair Left Right Val Image Restrict
            Ord Trans Lim Suc Omega Add Mul Exp Nat Unit Seed Stages
            N Zero Succ Plus Times Le Dvd Gcd Lcm Describes
            Edge Below Pos Mono Galois Adj Lattice
        """.split())
        for node in ast.walk(ast.parse(solver)):
            if not isinstance(node, ast.Constant) or not isinstance(node.value, str):
                continue
            text = node.value
            symbols = set(re.findall(r"\b([A-Za-z]+)\[", text))
            if text.isalpha():
                symbols.add(text)
            self.assertFalse(symbols & vocabulary, (node.lineno, text))
            self.assertNotIn("[] is a set", text)

    def test_search_survives_renaming_all_fixed_symbols(self):
        with runtime((ROOT / "public/editor/index.html").read_text()) as e:
            def try_rules(names):
                guard, edge, combine = names
                base = ("Theory Example", f"Formulators {guard}(), {edge}(,,), {combine}(,)",
                        f"Axiom For any p, if {guard}(p) then (for any a, b, c, "
                        f"if {edge}(p,a,b), {edge}(p,b,c) then {edge}(p,a,c))")
                goal = (f"Theorem For any d, u, v, w, if {guard}(d), "
                        f"{edge}(d,u,{combine}(v,w)), {edge}(d,{combine}(v,w),v) "
                        f"then {edge}(d,u,v)")
                rows = run(e, *base, goal, "Prove @4", seconds=3)
                self.assertTrue(all(r["status"] == "ok" for r in rows), rows[-1])
                return rows[-1]["economy"]["strategy"], rows[-1]["economy"]["selected_count"]
            expected = try_rules(("Carrier", "Link", "Merge"))
            for names in (("Trans", "Below", "Add"), ("Ord", "Edge", "Fibre"),
                          ("Pos", "Fun", "Copair"), ("N", "Rel", "Plus")):
                with self.subTest(names=names):
                    self.assertEqual(try_rules(names), expected)

    def test_indirect_proof_respects_bound_and_fixed_names(self):
        with runtime((ROOT / "public/editor/index.html").read_text()) as e:
            def prove(first, second):
                return run(e, "Theory Separation", "Formulators P(,), Q(,), U, V",
                           f"Axiom For any z, if P(z,U) then P(z,{first}) and Q({second},z)",
                           "Axiom For any x, y, if Q(x,y) then ¬(P(y,x))",
                           "Theorem For any t, we have ¬(P(t,U))", "Prove @5", seconds=1)

            # Independently freshened bound names describe the same closed term.
            rows = prove(":[a]", ":[b]")
            self.assertTrue(all(r["status"] == "ok" for r in rows))
            self.assertEqual(rows[-1]["economy"]["selected_count"], 3)
            other = prove("U", "V")
            self.assertTrue(all(r["status"] == "ok" for r in other[:4]))
            self.assertNotEqual(other[-1]["status"], "ok")

    def test_substitution_before_opening_a_subproof(self):
        with runtime((ROOT / "public/editor/index.html").read_text()) as e:
            # New shapes outside Basic Logic, including a ternary operation.
            for claim, count in (
                ("For any L(), f(), m, n, if m = n, L(f(m)) is false then L(f(n)) is false", 1),
                ("For any g(,,), p, q, r, s, t, u, if p = q, r = s, t = u then g(p,r,t) = g(q,s,u)", 3),
            ):
                rows = run(e, "Theory X", "Theorem " + claim, "Prove @2", seconds=2)
                self.assertTrue(all(r["status"] == "ok" for r in rows))
                score = rows[-1]["economy"]
                # The initial tactic still finds the shallow substitution.
                # A deeper alternative may win only on actual proof size.
                self.assertEqual(score.get("initial_strategy", score["strategy"]), "Equality substitution")
                self.assertEqual((score.get("initial_count", score["selected_count"]),
                                  score.get("initial_depth", score["selected_depth"])), (count, count))
                if "initial_count" in score:
                    self.assertLess(score["selected_units"], score["initial_units"])
                self.assertEqual(score["selected_count"], count)

    def test_specialising_retains_the_missing_premise(self):
        with runtime((ROOT / "public/editor/index.html").read_text()) as e:
            base = ("Theory X", "Theorem For any a, b, F(), G(), if F(a) then F(a) or G(b)",
                    "Prove @2")
            target = "Theorem For any t, u, P(), Q(), we have (P(t) ⇒ (P(t) ∨ Q(u)))"
            row = run(e, *base, target, "Prove @4", seconds=2)[-1]
            self.assertEqual(row["status"], "ok")
            self.assertEqual(row["economy"]["selected_depth"], 1)
            self.assertIn("Conclude @2(t, u, P(), Q())", row["sourceSteps"])
            # Replay the specialisation with the unmodified standalone checker.
            # With P(t) outstanding the conclusion must stay conditional.
        with runtime(build_checker.EDITOR.read_text()) as e:
            context = ("Theory X", "Axiom For any a, b, F(), G(), if F(a) then F(a) or G(b)",
                       "Formulators t, u, P(), Q()", "Conclude @2(t, u, P(), Q())")
            good = run(e, *context, "Conclude if P(t) then P(t) or Q(u)")
            self.assertTrue(all(r["status"] == "ok" for r in good))
            self.assertNotEqual(run(e, *context, "Conclude P(t) or Q(u)")[-1]["status"], "ok")
            self.assertNotIn("ada_search", sys.modules)

    def test_witness_depth_alternative_and_distinct_witnesses(self):
        with runtime((ROOT / "public/editor/index.html").read_text()) as e:
            base = ("Theory X", "Theorem For any a, X(), if X(a) then (there exists x such that X(x))",
                    "Prove @2")
            target = "Theorem For any R(), S(), if ∃(x)(R(x)), ∀(x)(R(x) ⇒ S(x)) then ∃(x)(S(x))"
            row = run(e, *base, target, "Prove @4", seconds=2)[-1]
            self.assertEqual(row["status"], "ok")
            score = row["economy"]
            self.assertEqual((score["initial_count"], score["initial_depth"]), (3, 6))
            self.assertEqual((score["shallow_count"], score["shallow_depth"]), (4, 4))
            # The fourth application saves an embedded proof. Compare the
            # full transcript as well as the fragment ranked by Leo.
            self.assertEqual((score["selected_count"], score["selected_depth"]), (4, 4))
            self.assertLess(score["selected_units"], score["initial_units"])
            with patch.object(e, "_leo_minimise", lambda a, req, original, *args: original):
                unoptimised = run(e, *base, target, "Prove @4", seconds=2)[-1]
            self.assertLess(row["proofUnits"], unoptimised["proofUnits"])
            # Two existential premises need not hold for the same witness.
            target = "Theorem For any A(), B(), if ∃(x)(A(x)) and ∃(y)(B(y)) then ∃(z)(A(z) ∧ B(z))"
            rows = run(e, *base, target, "Prove @4", seconds=1)
            self.assertIn(rows[-1]["status"], ("miss", "timeout"))

    def test_search_must_supply_checkable_steps(self):
        with runtime((ROOT / "public/editor/index.html").read_text()) as e:
            # Two existential subproofs select different facts from the same premise.
            theorem = "Theorem For any R(), S(), if ∃(x)(R(x) ∧ S(x)) then ∃(x)(R(x)) ∧ ∃(x)(S(x))"
            goal = ("Theory X", theorem, "Prove @2")
            rows = run(e, *goal, seconds=2)
            self.assertEqual([r['status'] for r in rows], ['ok', 'ok', 'ok'])
            solver = sys.modules["ada_search"]
            # An atomic goal still reaches the existing application strategies.
            atomic = run(e, "Theory X", "Axiom For any x, x = x", "Formulators a",
                         "Prove a = a", seconds=2)
            self.assertEqual(atomic[-1]['status'], 'ok')
            # A solver cannot certify its own answer by merely restating the goal.
            with patch.object(solver, 'propose', side_effect=lambda trial, target, *a, **k:
                              [['restate', str(target)]]) as propose:
                failed = run(e, *goal, seconds=2)
                self.assertTrue(propose.called)
                self.assertNotEqual(failed[1]['status'], 'ok')
                self.assertNotEqual(failed[-1]['status'], 'ok')


if __name__ == "__main__":
    unittest.main(verbosity=2)
