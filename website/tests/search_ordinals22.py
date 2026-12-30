"""Separate v22 training target, excluded from Peano Arithmetic scores.

Use the same single-worker launcher as the other targets. ADA_SOLVER may
point at a development build. Otherwise exercise the editor's own search.
Only the frozen public statements are read, never the manuscript or a proof.
"""
from copy import deepcopy
from hashlib import sha256
import importlib
import json
import os
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

from search_separation import ROOT, runtime
from search_ordinals22_data import TARGET


DIGEST = "07b67f0e50e0190ec7004a07c10d97dbd96e3f6ff83ade37ce7862b47197301c"


def context(editor):
    raw = json.dumps(TARGET, ensure_ascii=False, separators=(",", ":")).encode()
    if sha256(raw).hexdigest() != DIGEST:
        raise ValueError("The original Ordinals benchmark has changed")
    target = deepcopy(TARGET)
    ada = editor.ada
    ada.notebook(printing=False, mode="console")
    base = None
    # One public statement per declaration. No references, aliases, hints,
    # duplicate proof conclusions or saved strategy data enter this scope.
    for scope, count in zip(target["scopes"], (186, 174, 68), strict=True):
        if len(scope["steps"]) != count:
            raise ValueError("Wrong declaration boundary")
        scope.update(name="", theme="theory", prefix="", auto=True,
                     slots=[count + 1], reserved=scope["fixed"], display=[], abbreviations=[])
        for definition in scope["definitions"]:
            definition.update(role=None, strategies=[])
        base = editor._restore_import_scope(scope, base)

    # Parse the text without inserting a line into the proof context.
    body = target["declaration"].split(" 3.69. ", 1)[1].removesuffix(".")
    refs = editor._LineRefs()
    refs.bind([token for scope in target["scopes"] for token in scope["fixed"]])
    goal = editor._statement(body, refs, cite=True)
    if sha256(str(goal).encode()).hexdigest() != (
        "8313c61c6b1f80bc2b108a465cbc0e4c07a8e79388ab81601c0e05b3e3636925"
    ):
        raise ValueError(f"Unexpected formal statement {goal}")
    if any(goal == value for s in target["scopes"] for _, value in s["steps"]):
        raise ValueError("Target already present in context")
    return ada.argument(base, theme="fitch", dialect="original"), goal


def attempt(editor, seconds=12):
    trial, goal = context(editor)
    search = importlib.import_module("ada_search")
    solver_id = sha256(Path(search.__file__).read_bytes()).hexdigest()
    anonymous = search._search_anonymous

    def observe(scope, request, hints, row, budget, **options):
        if hints or row or options["similar"] or options["pattern"] is not None:
            raise ValueError("Automatic search must be unguided")
        return anonymous(scope, request, hints, row, budget, **options)

    result = dict(target="Ordinals 3.69", solver=solver_id, seconds=seconds)
    row = {}
    with patch.object(search, "_search_anonymous", side_effect=observe) as route:
        try:
            answer = editor._search_goal(trial, goal, (), row, seconds, "", None,
                                         False, None, True)
        except editor._TimedOut:
            answer = None
            result["reason"] = "timeout"
        route.assert_called_once()
    if not answer:
        return dict(result, status="open")
    if answer != goal or row.get("reusedProof"):
        raise ValueError("Expected a new proof of the exact request")

    recipe = editor._proof_recipe(trial, 0)
    with patch.dict(sys.modules, {"ada_search": None}):
        fresh, expected = context(editor)
        if expected != goal or not editor._reuse_proof(fresh, expected, recipe):
            raise ValueError("Independent replay failed")
    economy = row["economy"]
    return dict(result, status="verified", strategy=economy["strategy"],
                deductions=economy["selected_count"], depth=economy["selected_depth"])


def benchmark():
    html = (ROOT / "public/editor/index.html").read_text(encoding="utf8")
    with runtime(html) as editor:
        if os.environ.get("ADA_SOLVER"):
            solver = Path(os.environ["ADA_SOLVER"]).resolve(strict=True)
            if not (solver / "ada_search.py").is_file():
                raise FileNotFoundError(solver / "ada_search.py")
            sys.path.insert(0, str(solver))
        return attempt(editor)


class OrdinalsTraining(unittest.TestCase):
    def test_original_bounded_separation(self):
        result = benchmark()
        if result["status"] == "open":
            self.skipTest("Open v22 target. No verified proof of Ordinals 3.69 within budget.")
        self.assertEqual(result["status"], "verified")


if __name__ == "__main__":
    print(json.dumps(benchmark(), sort_keys=True))
