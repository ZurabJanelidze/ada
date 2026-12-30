"""Fresh search should see the same problem after a complete renaming.

Run from ADA_Website with python3 -B tests/search_opacity.py.
"""
from contextlib import ExitStack
import importlib
import unittest
from unittest.mock import patch

from search_separation import ROOT, runtime


# The third vocabulary swaps the labels on the two relations. Only the
# first one has a rule that leads to the target. The other is a decoy.
VOCABULARIES = (
    ("Anchor", "Arc[][]", "Shadow[][]", "Attached[]", "Good[]", "Twin[][]", "alpha", "beta", "probe"),
    ("BasePoint", "[] connects []", "[] avoids []", "[] is incident", "Flag[]", "[] copies []",
     "inputPoint", "outputPoint", "testPoint"),
    ("UnitPoint", "Shadow[][]", "Arc[][]", "Good[]", "Attached[]", "Other[][]", "left", "right", "arg"),
)


class SearchOpacity(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        stack = ExitStack()
        cls.addClassCleanup(stack.close)
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        cls.editor = stack.enter_context(runtime(html))
        cls.search = importlib.import_module("ada_search")
        cls.ada = cls.editor.ada

    def problem(self, vocabulary, *, decoy=False):
        ada = self.ada
        a, rel, noise, mid, end, alias, x, y, z = vocabulary
        ada.notebook(printing=False, mode="console")
        theory = ada.argument(name="Label" + a, theme="theory", dialect="original")
        for token in (a, rel, noise, mid, end):
            theory.assume(token)

        def call(token, *args):
            return str(ada._fill_slots(ada.exp(token), list(args)))

        definition = theory.introduce(alias, (x, y), call(rel, x, y))
        theory.learn_definition(definition, origin="theorem")
        theory.assume(f"[{x}][{y}][{call(rel, x, y)}]:[{call(mid, x)}]")
        theory.assume(f"[{x}][{call(mid, x)}]:[{call(end, x)}]")
        premise = call(noise if decoy else rel, z, a)
        goal = ada.exp(f"[[{z}][{premise}]:[{call(end, z)}]]")
        return ada.argument(theory, theme="fitch", dialect="original"), goal

    def test_same_problem_and_checked_restore(self):
        seen = []
        search = self.search._search_anonymous

        def inspect(trial, request, hints, row, budget, **kw):
            self.assertFalse(hints)
            self.assertFalse(kw["similar"])
            self.assertIsNone(kw["pattern"])
            self.assertEqual(row, {})
            self.assertFalse(trial._name)
            self.assertFalse(trial._lineNoPrefix)
            seen.append((tuple(map(str, trial._available())), str(request), tuple(trial._definitions)))
            return search(trial, request, hints, row, budget, **kw)

        with patch.object(self.search, "_search_anonymous", inspect):
            for vocabulary in VOCABULARIES:
                branch, goal = self.problem(vocabulary)
                row = {"target": "Metadata" + vocabulary[0], "requestedExpression": str(goal)}
                result = self.editor._search_goal(branch, goal, (), row, 2, "1.5", None, False, None, True)
                self.assertEqual(result, goal)
                recipe = self.editor._proof_recipe(branch, 0)
                self.assertTrue(recipe)
                self.assertIn(vocabulary[0], str(recipe))
                # The application terms as well as the final conclusion
                # must have been translated back into the source language.
                rules, masked, _ = seen[-1]
                for value in rules + (masked,):
                    for token in self.ada.reservedTokens(self.ada.exp(value)):
                        if not self.ada._fixedSemanticToken(token):
                            self.assertNotIn(token.replace("[]", ""), str(recipe))
                other, target = self.problem(vocabulary)
                self.assertTrue(self.editor._reuse_proof(other, target, recipe))
        self.assertEqual(len(seen), len(VOCABULARIES))
        self.assertTrue(seen[0][2])
        for snapshot in seen:
            self.assertEqual(snapshot, seen[0])
            for words in VOCABULARIES:
                for token in words:
                    self.assertNotIn(token.replace("[]", ""), repr(snapshot))

    def test_jake_sees_the_same_positions_after_renaming_and_changing_notation(self):
        engine = importlib.import_module("ada_jake")
        seen = []
        actual = engine._index

        def inspect(trial, goal, end):
            view = actual(trial, goal, end)
            self.assertFalse(trial._name)
            seen.append((str(goal), tuple(view.statements), tuple(trial._definitions)))
            return view

        with patch.object(engine, "_index", inspect):
            for vocabulary in VOCABULARIES:
                trial, goal = self.problem(vocabulary)
                report = {"target": vocabulary[0], "requestedExpression": str(goal)}
                recipe = engine.propose(trial, goal, (), report, 2, similar=False, pattern=None,
                                        max_depth=16, max_attempts=4096)
                self.assertTrue(recipe)
                self.assertFalse(trial._steps)
                self.assertTrue(self.editor._reuse_proof(trial, goal, recipe))
                self.assertEqual(report["economy"]["engineVersion"], 1)
        self.assertEqual(len(seen), len(VOCABULARIES))
        for snapshot in seen:
            self.assertEqual(snapshot, seen[0])
            for vocabulary in VOCABULARIES:
                for token in vocabulary:
                    self.assertNotIn(token.replace("[]", ""), repr(snapshot))

    def test_decoy_does_not_inherit_the_rule(self):
        # The original name of the useful predicate is now on the decoy.
        branch, goal = self.problem(VOCABULARIES[-1], decoy=True)
        recipe = self.search.propose(branch, goal, (), {}, 0.1, similar=False,
                                     pattern=None, max_depth=6, max_attempts=256)
        self.assertFalse(recipe)

    def test_automatic_path_cannot_use_author_or_definition_guidance(self):
        def forbidden(*args, **kwargs):
            self.fail("An automatic attempt called the guided search path")

        branch, goal = self.problem(VOCABULARIES[0], decoy=True)
        branch.manuscript = "arbitrary metadata"
        branch._prefix = "arbitrary prefix"
        branch._label = "arbitrary label"
        from dataclasses import replace
        branch._definitions = tuple(
            replace(d, origin="arbitrary origin", role="arbitrary role", strategies=("special",))
            for d in branch._definitions)
        scope = self.search._AnonymousScope(branch, goal)
        self.assertFalse(hasattr(scope.trial, "manuscript"))
        self.assertFalse(scope.trial._label or scope.trial._prefix)
        self.assertTrue(scope.trial._definitions)
        for definition in scope.trial._definitions:
            self.assertFalse(definition.origin or definition.role or definition.strategies)
        # Reach the last resort on a decoy with no derivation. Only plain
        # kernel application may be invoked, including after a failed tactic.
        original = self.ada.argument.compute
        attempts = []

        def compute(proof, target, **kw):
            attempts.append(kw.get("_learned", True))
            return original(proof, target, **kw)

        with patch.object(self.editor, "_guided_compute", forbidden), \
                patch.object(self.ada.argument, "_try_learned", forbidden), \
                patch.object(self.ada.argument, "compute", compute):
            self.assertFalse(self.search.propose(branch, goal, (), {}, 2, similar=False,
                                               pattern=None, max_depth=6, max_attempts=512))
        self.assertEqual(attempts, [False])

    def test_author_directions_are_explicit_only(self):
        branch, goal = self.problem(VOCABULARIES[1])
        for hints, similar in ((("provided",), False), ((), True)):
            with self.subTest(hints=hints, similar=similar), \
                    patch.object(self.search, "_search_anonymous") as auto, \
                    patch.object(self.editor, "_guided_compute", return_value=False) as guided:
                self.search.propose(branch, goal, hints, {}, 1, similar=similar,
                                    pattern=None, max_depth=6, max_attempts=256)
                auto.assert_not_called()
                guided.assert_called_once()
                self.assertEqual(guided.call_args.args[2], hints)
                self.assertEqual(guided.call_args.kwargs["similar"], similar)

    def test_higher_order_matching_without_a_recursive_step(self):
        from search_separation import run
        prefix = ("Theory Example", "Formulators Seen(), Red(), Blue(), a, b",
                  "Axiom Red(a)", "Axiom Red(b)",
                  "Axiom For any P(), if P(a), P(b) then (for any t, if Seen(t) then P(t))")
        goal = "Theorem For any x, if Seen(x) then Red(x)"
        for lines, claim, expected in (
            (prefix, goal, True),
            (prefix[:2] + prefix[3:], goal, False),
            (prefix[:3] + prefix[4:], goal, False),
            (prefix[:-1], goal, False),
            (prefix, goal.replace('Red', 'Blue'), False),
        ):
            with self.subTest(lines=lines, claim=claim):
                rows = run(self.editor, *lines, claim, f"Prove @{len(lines)+1}", seconds=1)
                self.assertTrue(all(r["status"] == "ok" for r in rows[:-2]), rows)
                self.assertEqual(rows[-1]["status"] == "ok", expected)
                if expected:
                    self.assertEqual(rows[-1]["economy"]["strategy"], "Higher-order rule matching")

    def test_no_embedded_statements_or_external_advice(self):
        # A guard against the earlier routes for introducing hints. A
        # structural heuristic can still require manual algorithm review.
        import ast
        from search_separation import source
        html = (ROOT / "public/editor/index.html").read_text()
        for tag in ("search-source", "anna-source", "cole-source", "lisa-source",
                    "jake-source", "iris-source", "saturation-source"):
            with self.subTest(module=tag):
                self.check_source(ast.parse(source(html, tag)), tag)

    def check_source(self, tree, tag):
        import ast
        modules = {"ada", "ada_editor_engine", "collections", "functools", "itertools", "time", "re"}
        if tag in ("anna-source", "cole-source"):
            modules.add("ada_search")
        if tag in ("cole-source", "lisa-source"):
            modules.add("ada_anna")
        if tag == "jake-source":
            modules.update(("ada_search", "ada_anna", "ada_saturation"))
        if tag == "iris-source":
            modules.update(("ada_search", "ada_saturation"))
        if tag == "saturation-source":
            modules.add("contextlib")
        for node in ast.walk(tree):
            if isinstance(node, ast.Import):
                self.assertFalse({m.name for m in node.names} - modules)
            if isinstance(node, ast.ImportFrom):
                if tag == "search-source" and node.module == "ada_anna":
                    self.assertEqual([item.name for item in node.names], ["_join_methods"])
                elif tag == "search-source" and node.module == "contextvars":
                    self.assertEqual([item.name for item in node.names], ["ContextVar"])
                else:
                    self.assertIn(node.module, modules)
                if node.module == "ada_editor_engine":
                    imported = {n.name for n in node.names}
                    self.assertLessEqual(imported, {"_guided_compute", "_proof_recipe", "_reuse_proof"})
            if isinstance(node, ast.Name):
                self.assertNotIn(node.id, {"open", "eval", "exec", "compile", "__import__"})
            if isinstance(node, ast.Constant) and isinstance(node.value, str):
                # Permit anonymous syntax fragments and zero-filled slots.
                # A literal formula with named variables is never needed.
                self.assertNotRegex(node.value, r"\[[^\[\]\W\d]|[^\W\d]\[")
                self.assertFalse(any(0xE000 <= ord(c) <= 0xF8FF for c in node.value))
            if isinstance(node, ast.Attribute):
                self.assertNotIn(node.attr, {"strategies", "origin", "role", "recipes"})
        # No module-level formulas, precomputed signatures or proof tables.
        for node in tree.body:
            if isinstance(node, (ast.Assign, ast.AnnAssign)):
                rhs = node.value
                self.assertIsInstance(rhs, ast.Call)
                self.assertIsInstance(rhs.func, ast.Name)
                if tag == "search-source" and rhs.func.id == "ContextVar":
                    # A request may install its own syntax pool. No cached
                    # formulas or advice can be supplied as the default.
                    self.assertEqual([arg.arg for arg in rhs.keywords], ["default"])
                    self.assertIsNone(ast.literal_eval(rhs.keywords[0].value))
                    self.assertEqual(len(rhs.args), 1)
                    self.assertIsInstance(ast.literal_eval(rhs.args[0]), str)
                    continue
                self.assertEqual(rhs.func.id, "range")

    def test_chaining_across_arities_and_rule_orders(self):
        # Generate new languages and vary the proof shape, including the
        # number of rules along the path. No arithmetic or order laws.
        from random import Random
        rng = Random(120731)
        ada = self.ada

        for arity, length in ((1, 2), (2, 4), (3, 3), (5, 2)):
            labels = [f"r{rng.randrange(1000000)}" for _ in range(length + 1)]
            variables = [f"x{i}" for i in range(arity)]
            inputs = [f"y{i}" for i in range(arity)]

            def args(seq):
                return "".join(f"[{x}]" for x in seq)

            rules, terms = [], list(inputs)
            for left, right in zip(labels, labels[1:]):
                order = list(range(arity))
                rng.shuffle(order)
                outputs = [variables[i] for i in order]
                rules.append(f"{args(variables)}[{left}{args(variables)}]:[{right}{args(outputs)}]")
                terms = [terms[i] for i in order]
            target = ada.exp(f"[{args(inputs)}[{labels[0]}{args(inputs)}]:[{labels[-1]}{args(terms)}]]")

            def build(order):
                ada.notebook(printing=False, mode="console")
                theory = ada.argument(name="Example", theme="theory", dialect="original")
                for label in reversed(labels):
                    theory.assume(label + "[]" * arity)
                for law in order:
                    theory.assume(law)
                return ada.argument(theory, theme="fitch", dialect="original")

            for order in (rules, list(reversed(rules))):
                with self.subTest(arity=arity, length=length, first=order[0]):
                    branch = build(order)
                    row = {}
                    result = self.editor._search_goal(
                        branch, target, (), row, 1, "A", None, False, None, True
                    )
                    self.assertEqual(result, target)
                    self.assertEqual(row["economy"]["selected_count"], length)
                    recipe = self.editor._proof_recipe(branch, 0)
                    self.assertTrue(self.editor._reuse_proof(build(order), target, recipe))
            # Removing an intermediate rule must break the derivation.
            del rules[length // 2]
            self.assertFalse(self.search.propose(build(rules), target, (), {}, 0.25,
                                                similar=False, pattern=None,
                                                max_depth=6, max_attempts=512))


if __name__ == "__main__":
    unittest.main(verbosity=2)
