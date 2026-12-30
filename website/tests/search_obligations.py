"""Check the solver bundled with the editor on scoped obligations."""

import importlib
from time import monotonic
import unittest

from search_separation import ROOT, runtime


def exercise(engine, ada_search, name, symbols, laws, target, expected=True, alias=False):
    ada = engine.ada
    ada.notebook(printing=False, mode="console")
    theory = ada.argument(name="Trial", theme="theory", dialect="original", auto_declare=True)
    for symbol in symbols:
        theory.assume(symbol)
    for law in laws:
        theory.assume(ada.exp(law))
    trial = ada.argument(theory, theme="fitch", dialect="original")
    goal = ada.exp(target)
    scope = ada_search._AnonymousScope(trial, goal)
    result = ada_search._obligation_proposals(scope.trial, scope.request, monotonic() + 1)
    assert bool(result) == expected, (name, result)
    if result:
        tag, plan = result[0]
        assert engine._reuse_proof(scope.trial._branch(), scope.request, plan)
        translated = scope.translate(plan)
        assert engine._reuse_proof(trial._branch(), goal, translated)
        if alias:
            assert any(op[0] == "introduce" and op[2] for op in plan[0][1])
        assert tag == "Scoped rule obligations"


def projections(engine, ada_search):
    for symbols in (
        ("Guard", "Pair", "Good", "Done", "Test", "Result"),
        ("K", "L", "M", "N", "O", "P"),
    ):
        H, R, Q, U, S, T = symbols
        declared = [f"{f}" + "[]" * n for f, n in zip(symbols, (1, 3, 2, 1, 3, 2))]
        rule = (
            f"[[x][F[][]][{H}[x]]"
            f"[[a][b][{R}[x][a][b]]:[{Q}[x][F[a][b]]]]"
            f":[{U}[x]][[a][b][{S}[x][a][b]]:[{T}[x][F[a][b]]]]]"
        )
        declared += ["J[][]"]
        for choice in ("s", "t", "J[t][s]"):
            target = (
                f"[[k][{H}[k]]"
                f"[[s][t][{R}[k][s][t]]:[{Q}[k][{choice}]]]"
                f":[{U}[k]][[s][t][{S}[k][s][t]]:[{T}[k][{choice}]]]]"
            )
            exercise(engine, ada_search, "Choose " + choice, declared, [rule], target, alias=choice in ("s", "t"))
            exercise(engine, ada_search, "Guard omitted", declared, [rule], target.replace(f"[{H}[k]]", ""), False)
            conflict = target.replace(
                f"[{T}[k][{choice}]]", f"[{T}[k][{'s' if choice=='t' else 't'}]]"
            )
            exercise(engine, ada_search, "Conflicting occurrences", declared, [rule], conflict, False)


class ObligationTests(unittest.TestCase):
    def test_matching_and_capture(self):
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf8")
        with runtime(html) as engine:
            projections(engine, importlib.import_module("ada_search"))


if __name__ == "__main__":
    unittest.main()
