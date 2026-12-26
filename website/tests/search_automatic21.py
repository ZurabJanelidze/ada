"""Exercise the public automatic route without supplying the strategy labels."""

import re
import importlib
import unittest
from unittest.mock import patch

import search_examples21 as fixtures
from search_separation import ROOT, runtime


def auto(engine, symbols, rules, goal, definition, rename, secs):
    change = lambda t: re.sub(r"[A-Za-z]+", lambda m: "Name" + m.group(), t) if rename else t
    ada = engine.ada
    search = importlib.import_module("ada_search")
    ada.notebook(printing=False, mode="console")
    theory = ada.argument(name=change("Example"), theme="theory", dialect="original", auto_declare=True)
    for name in symbols.split():
        theory.assume(change(name))
    if definition:
        name, params, formula = definition
        theory.introduce(change(name), tuple(map(change, params)), change(formula))
    for law in rules:
        theory.assume(ada.exp(change(law)))
    trial = ada.argument(theory, theme="fitch", dialect="original")
    copy = trial._branch()
    request = ada.exp(change(goal))
    row = {}
    captured = []
    route = search._search_anonymous

    def observe(a, q, hints, row, budget, **kwargs):
        assert not hints and not row and not kwargs["similar"] and kwargs["pattern"] is None
        captured.append((tuple(map(str, a._available())), str(q), str(a._definitions)))
        return route(a, q, hints, row, budget, **kwargs)

    with patch.object(search, "_search_anonymous", observe):
        try:
            result = engine._search_goal(trial, request, (), row, secs, "", None, False, None, True)
        except engine._TimedOut:
            if secs >= 1:
                raise
            result = None
    assert len(captured) == 1
    if result:
        assert result == request
        assert engine._reuse_proof(copy, request, engine._proof_recipe(trial, 0))
    return captured, bool(result), row.get("economy", {}).get("strategy")


class AutomaticExamples(unittest.TestCase):
    def test_unguided_examples_and_renaming(self):
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf8")
        with runtime(html) as engine:
            numbers = []

            def example(
                number, method, label, symbols, rules, goal, missing, contributors=(), definition=None
            ):
                # No method or label is passed to the automatic engine.
                numbers.append(number)
                with self.subTest(entry=number):
                    plain, ok, _ = auto(engine, symbols, rules, goal, definition, False, 3)
                    renamed, again, _ = auto(engine, symbols, rules, goal, definition, True, 3)
                    self.assertEqual(plain, renamed)
                    self.assertTrue(ok and again)
                    weakened = (
                        ([l for l in rules if l != missing], goal)
                        if missing in rules
                        else (rules, goal.replace(missing, "", 1))
                    )
                    _, accepted, _ = auto(engine, symbols, *weakened, definition, True, 0.5)
                    # A bounded failure, including a timeout, is not a claim of non-derivability.
                    self.assertFalse(accepted)

            with patch.object(fixtures, "example", example):
                fixtures.examples()
            self.assertEqual(numbers, list(range(165, 188)))


    def test_nested_arguments(self):
        """Check a rewrite inside a rule and a definition with a shared witness."""
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf8")
        with runtime(html) as engine:
            laws = [
                '[[P[]][P[r]][[x][S[x]][P[x]]:[P[A[x]]]]:[[y][S[y]]:[P[y]]]]',
                '[[W[]][W[L[r]]]:[W[r]]]',
                '[[x][S[x]]:[[W[]][W[L[A[x]]]]:[W[B[L[x]]]]]]',
                '[[U[r]]:[V[r]]]',
                '[[z][[U[z]]:[V[z]]]:[[U[B[z]]]:[V[B[z]]]]]',
            ]
            definition = ('D[]', ('x',), ':[w][R[x][w]][Q[w]]')
            data = [
                ('r S[] A[] B[] L[] U[] V[]', laws, '[[x][S[x]]:[[U[L[x]]]:[V[L[x]]]]]',
                 laws[:-1], None),
                ('Q[] R[][]', [], '[[a][D[a]]:[b][R[a][b]][Q[b]]]', [],
                 definition),
            ]
            for symbols, rules, goal, reduced, definition in data:
                with self.subTest(goal=goal):
                    first, ok, _ = auto(engine, symbols, rules, goal, definition, False, 6)
                    second, again, _ = auto(engine, symbols, rules, goal, definition, True, 6)
                    self.assertEqual(first, second)
                    self.assertTrue(ok and again)
                    weaker = ('D[]', ('x',), ':[w][R[x][w]]') if definition else None
                    _, accepted, _ = auto(engine, symbols, reduced, goal, weaker, True, 0.5)
                    self.assertFalse(accepted)


if __name__ == "__main__":
    unittest.main()
