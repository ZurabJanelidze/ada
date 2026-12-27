"""A shared deduction must be valid before entering either subproof."""

from copy import deepcopy
from time import monotonic
from unittest import TestCase, main

from search_separation import ROOT, runtime


class Sharing(TestCase):
    def test_shared_and_local_premises(self):
        html = (ROOT / "public/editor/index.html").read_text(encoding="utf-8")
        with runtime(html, kernel="60") as editor:
            import ada
            import ada_search as search

            for symbols in ("PQRSa", "UVWXb"):
                for shared in (True, False):
                    with self.subTest(symbols=symbols, shared=shared):
                        p, q, r, s, a = symbols
                        ada.notebook(printing=False, mode="console")
                        theory = ada.argument(name="Example", theme="theory", dialect="original")
                        for token in (p + "[]", q + "[]", r + "[]", s + "[]", a):
                            theory.assume(token)
                        law = f"[x][{p}[x]]:[{q}[x]]"
                        theory.assume(ada.exp(law))
                        if shared:
                            theory.assume(ada.exp(f"{p}[{a}]"))
                        trial = ada.argument(theory, theme="fitch", dialect="original")
                        prefix = "" if shared else f"[{p}[{a}]]"
                        premises = [prefix + f"[{k}[{a}]]" for k in (r, s)]
                        result = f"[{q}[{a}]]"
                        request = ada.exp("".join(f"[{lhs}:{result}]" for lhs in premises))
                        plan = []
                        for lhs in premises:
                            steps = [
                                ["assume", lhs],
                                ["apply", law, [a], []],
                                ["restate", result],
                            ]
                            plan.append(["argument", steps, None])
                        plan.append(["restate", str(request)])
                        before = deepcopy(plan)
                        self.assertTrue(editor._reuse_proof(trial._branch(), request, plan))
                        self.assertEqual(
                            search._share_applications(trial, request, plan, monotonic()), plan
                        )
                        with editor._proposal_scope(("saturated", False, 1, 0)):
                            revised = search._checked_plan(trial, request, plan)
                            self.assertEqual(search.cost(revised)[0], 1 if shared else 2)
                            self.assertTrue(editor._reuse_proof(trial._branch(), request, revised))
                        self.assertEqual(plan, before)


if __name__ == "__main__":
    main()
