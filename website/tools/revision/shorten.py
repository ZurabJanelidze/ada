"""Offline comparison of checked top-level proofs with fresh v60 engine searches.

Put the original manuscripts under $ADA_REVISION_ROOT/original. Run this
script with the file paths and then shorten-write.py with their stems.
The solver sees the ordinary interactive request and the checked prefix.
The proposed edits need a fresh, full replay after rendering and final
certification before publication.
"""

import argparse
import gzip
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "tests"))
from search_separation import runtime, source  # noqa: E402

ORIGINALS = Path(os.getenv("ADA_REVISION_ROOT", "/tmp/ada-revise-2026")) / "original"
WORK = ORIGINALS.parent / "shortening" / os.getenv("ADA_SHORTEN_BATCH", "")
READER = Path(__file__).with_name("shorten-plan.mjs")
html = (ROOT / "public/editor/index.html").read_text()
html = html.replace(source(html, "search-source"), (ROOT / "src/search/ada_search.py").read_text())
engine_fingerprint = hashlib.sha256(
    (source(html, "language-source") + source(html, "ada-source-v60")).encode()
).digest()


def encode(data):
    return json.dumps(data, separators=(",", ":"), ensure_ascii=False)


def save(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".part")
    tmp.write_text(encode(data))
    tmp.replace(path)


def read_plan(raw, output=None):
    plan = json.loads(subprocess.check_output(["node", str(READER), str(raw)]))
    if output:
        save(output, plan)
    return plan


def snapshot(items):
    return (
        WORK
        / "contexts"
        / (hashlib.sha256(engine_fingerprint + encode(items).encode()).hexdigest() + ".gz")
    )


def checked(row):
    return row.get("status") in ("ok", "idle", "note") and not any(
        row.get(k) for k in ("pending", "provisional", "dependencies", "deferred", "searchDeferred")
    )


def check(e, p):
    cache = e.DocumentCache()
    cache.strict_insertion = True
    cache.batch_partial = True
    cache.search_lines = set()
    cache.structure_replay = p.get("replayLines", {})
    cache.export_python = False
    im = p["imports"]
    cache.capture_imports = bool(im)
    for k in range(len(im), 0, -1):
        path = snapshot(im[:k])
        if path.exists():
            cache.import_snapshot = json.loads(gzip.decompress(path.read_bytes()))
            cache.capture_imports = k < len(im)
            break
    result = e.run_document(p["lines"], p["numbers"], False, imports=im, seconds=0, cache=cache)
    if result.get("importError"):
        raise ValueError(result["importError"])
    if cache.capture_imports and cache.captured_imports:
        path = snapshot(im)
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix("." + str(os.getpid()) + ".tmp")
        tmp.write_bytes(gzip.compress(encode(cache.captured_imports).encode(), compresslevel=1))
        tmp.replace(path)
    rows = result["rows"]
    bad = [
        (i, p["numbers"][i], p["lines"][i][:85], row.get("message", "")[:140])
        for i, row in enumerate(rows)
        if not checked(row)
    ]
    return cache, rows, bad


def trial(e, cache, p, b, engine, seconds, injection=1):
    start = b["begin"]
    cache.run.undo(start)
    number = b["label"] + ".1"
    cache.search_lines = {number}
    cache.structure_replay = {}
    cache.search_engine = engine
    cache.uniform_search = cache.saturated_search = True
    cache.badge_injection = injection
    budget = e._DocumentBudget(None)
    budget.memory = cache
    budget.strict_only = True
    end = b["link"]
    lines = p["lines"][: start + 1] + ["Prove @" + b["number"], p["lines"][end - 1], p["lines"][end]]
    numbers = p["numbers"][: start + 1] + [number, p["numbers"][end - 1], p["numbers"][end]]
    rows, _, _ = e._run_lines(
        lines,
        numbers,
        **cache.options,
        seconds=seconds,
        report=budget,
        expand=False,
        resume=cache.run,
    )
    row = rows[start + 1]
    cost = rows[start].get("proofCost")
    if (
        not cost
        or not all(checked(r) for r in rows[start:])
        or not checked(rows[b["head"]])
        or not row.get("checkedSteps")
    ):
        return None, row.get("message") or rows[-2].get("message") or "Unconfirmed proof"
    return (cost, dict(row), rows[b["head"]]["value"]), None


def compare(e, name, raw, args):
    start = time.monotonic()

    def log(*s):
        print(name, round(time.monotonic() - start, 2), *s, flush=True)

    p = read_plan(raw, WORK / "plans" / (name + ".json"))
    log("reading", len(p["lines"]), len(p["blocks"]))
    e.ada.notebook(printing=False, mode="console")
    cache, rows, bad = check(e, p)
    if bad:
        log("baseline issues", len(bad), bad[:2])
        save(WORK / "logs" / (name + ".errors.json"), bad)
        if not args.partial:
            return
    targets = []
    for b in p["blocks"]:
        head, header = rows[b["head"]], rows[b["begin"]]
        if not checked(head) or not checked(header) or not header.get("proofCost"):
            continue
        n = header["proofCost"][0]
        if n < 2:
            continue
        if args.min_repeats:
            # Select proof blocks for a fresh search. No source text from
            # these blocks is supplied to any solver.
            uses = [
                line.strip()
                for line in p["lines"][b["begin"] : b["link"]]
                if line.strip().lower().startswith("conclude by @")
            ]
            if len(uses) - len(set(uses)) < args.min_repeats:
                continue
        if n >= args.min_cost or not args.cost_only and " iff " in p["lines"][b["head"]]:
            targets.append(b)
    log("targets", len(targets), "reused", cache.reused_imports)
    e.ada._Exp, e.ada._notebook, e.ada._expNo = cache.registry, cache.notebook, cache.run.expno
    path = WORK / "candidates" / (name + ".json")
    previous = (
        {b["unit"]: b for b in json.loads(path.read_text())} if args.refine and path.exists() else {}
    )
    results = list(previous.values())
    for b in reversed(targets):
        cost = rows[b["begin"]]["proofCost"]
        token = rows[b["head"]]["value"]
        attempts = {}
        best = None
        seconds = args.seconds * (2 if " iff " in p["lines"][b["head"]] else 1)
        for engine in args.engines.split(","):
            t = time.monotonic()
            output, problem = trial(e, cache, p, b, engine, seconds, args.injection)
            attempts[engine] = [
                round(time.monotonic() - t, 4),
                problem[:80] if problem else output[0],
            ]
            if not output:
                continue
            new, row, value = output
            if value != token or new[0] >= cost[0] or not row.get("economy"):
                continue
            if not best or new < best["after"]:
                best = dict(
                    before=cost,
                    after=new,
                    result=row,
                    engine=engine,
                    stamp=b["stamp"],
                    unit=b["unit"],
                    value=token,
                )
            if best and best["after"][0] <= 1:
                break
        if best and (best["unit"] not in previous or best["after"] < previous[best["unit"]]["after"]):
            results = [x for x in results if x["unit"] != best["unit"]]
            results.append(best)
            save(path, results)
        log(b["stamp"], cost[0], "->", best and best["after"][0], encode(attempts))
    save(path, results)
    log("finished", len(targets), len(results))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("inputs", type=Path, nargs="+")
    parser.add_argument("--min-cost", type=int, default=8)
    parser.add_argument("--min-repeats", type=int, default=0)
    parser.add_argument("--cost-only", action="store_true")
    parser.add_argument("--partial", action="store_true")
    parser.add_argument("--refine", action="store_true")
    parser.add_argument("--seconds", type=float, default=0.16)
    parser.add_argument("--engines", default="tess,leo,anna,iris")
    parser.add_argument("--injection", type=int, choices=[0, 1, 2], default=1)
    parser.add_argument("--any-map", action="store_const", dest="injection", const=None)
    args = parser.parse_args()
    for raw in args.inputs:
        with runtime(html, kernel="60") as e:
            compare(e, raw.stem, raw, args)
