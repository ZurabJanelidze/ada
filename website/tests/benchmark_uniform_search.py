"""Paired, single-process benchmark of the built editor.

Run from ADA_Website with
    PYTHONHASHSEED=0 python3 -B tests/benchmark_uniform_search.py

Use fresh documents, no saved proofs and no hints. Time only the proposal
phase recorded by the search engine. Check the resulting text separately
with search disabled. Timings describe small isolated goals, not a whole
library rebuild or a browser running parallel workers.
"""
import argparse
import statistics
import sys
import time

from editor_term_binders import INTRO
from search_separation import ROOT, runtime


ENGINES = ("leo", "anna", "cole", "lisa")

# Standalone statements from Principles v7, including two whose published
# proofs used mixed open templates. No previous proof is given to an engine.
PRINCIPLES = (
    ("symmetry", "For any x, y if x = y then y = x"),
    ("transitivity", "For any x, y, z if x = y, y = z then x = z"),
    ("cases", "For any x, y, z, X(), Y(), Z(), if (X(x) or Y(y)), "
     "(X(x) implies Z(z)), (Y(y) implies Z(z)) then Z(z)"),
    ("restriction-2.3", "For any a, X(), (for any t, if t = a then X(t)) iff X(a)"),
    ("restriction-2.5", "For any p, q, V(), (for any d, if (d = p or d = q) then V(d)) "
     "iff (V(p) and V(q))"),
)
CASES = [(name, ("Theory Cases", "Theorem " + statement)) for name, statement in PRINCIPLES]
CASES.append(("bound-set", (*INTRO, "Theorem For any a, P(), we have ({x∈a|P(x)}) is a set")))


def numbers(lines):
    """Match proofNumbers in the editor for generated nested blocks."""
    levels = [0]
    for line in lines:
        levels[-1] += 1
        yield ".".join(map(str, levels))
        if line in ("Proof", "Argument"):
            levels.append(0)
        elif line == "QED":
            levels.pop()


def run_case(editor, engine, prefix, uniform, seconds):
    def run(lines, limit):
        editor.ada.notebook(printing=False, mode="console")
        cache = editor.DocumentCache()
        cache.search_engine = engine
        cache.uniform_search = uniform
        cache.strict_insertion = True
        return editor.run_document(lines, list(numbers(lines)), seconds=limit, cache=cache)["rows"]

    search = run([*prefix, f"Prove @{len(prefix)}"], seconds)[-1]
    if search["status"] == "miss":
        return None, False
    if search["status"] != "ok" or not search.get("sourceSteps"):
        raise AssertionError((engine, prefix[-1], search.get("message")))
    score = search["economy"]
    if score["engine"] != engine:
        raise AssertionError((engine, score["engine"]))
    replay = run([*prefix, *search["sourceSteps"]], 0)
    for row in replay:
        if row["status"] != "ok" or row.get("pending") or row.get("provisional"):
            raise AssertionError((engine, prefix[-1], "replay", row.get("message")))
        if uniform and row.get("uniformity"):
            raise AssertionError((engine, prefix[-1], "mixed", row["uniformity"]))
    return score["searchMillis"], any(r.get("uniformity") for r in replay)


def benchmark(editor, engines, repeats, seconds):
    if not hasattr(editor.ada, "uniform_search_active"):
        raise RuntimeError("Rebuild the editor with uniform search before benchmarking.")
    totals = {False: [], True: []}
    solved = {False: 0, True: 0}
    flagged = {False: 0, True: 0}
    attempted = len(CASES) * len(engines) * repeats
    print("Engine  Goal                  Off ms   On ms  Paired trials", file=sys.__stdout__)
    for engine in engines:
        # Exclude imports and lazy initialisation in both modes.
        for mode in (False, True):
            run_case(editor, engine, CASES[0][1], mode, seconds)
        for case_index, (name, prefix) in enumerate(CASES):
            pairs = []
            for i in range(repeats):
                # Reverse the order on successive trials to balance warm caches.
                order = (True, False) if (i + case_index) % 2 else (False, True)
                sample = {}
                for mode in order:
                    ms, mixed = run_case(editor, engine, prefix, mode, seconds)
                    if ms is not None:
                        solved[mode] += 1
                        flagged[mode] += mixed
                        sample[mode] = ms
                if len(sample) == 2:
                    pairs.append(sample)
                    for mode, value in sample.items():
                        totals[mode].append(value)
                time.sleep(.04)
            timings = [f"{statistics.median(p[mode] for p in pairs):7.2f}" if pairs else "    n/a"
                       for mode in (False, True)]
            print(f"{engine:7} {name:20} {timings[0]} {timings[1]}  {len(pairs)}/{repeats}",
                  file=sys.__stdout__, flush=True)
    print(f"Replayed off {solved[False]}/{attempted}, on {solved[True]}/{attempted}. "
          f"Mixed proofs off {flagged[False]}, on {flagged[True]}.", file=sys.__stdout__)
    off, on = map(sum, (totals[False], totals[True]))
    if not off:
        raise RuntimeError("No paired successful timings.")
    print(f"Matched search times for {len(totals[False])} pairs, "
          f"off {off:.2f} ms, on {on:.2f} ms, change {on / off - 1:+.1%}.",
          file=sys.__stdout__)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--engines", nargs="+", choices=ENGINES, default=ENGINES)
    parser.add_argument("--repeats", type=int, default=2)
    parser.add_argument("--seconds", type=float, default=.6)
    args = parser.parse_args()
    if args.repeats < 1 or args.seconds <= 0:
        parser.error("Use at least one trial and a positive search budget.")
    with runtime((ROOT / "public/editor/index.html").read_text(encoding="utf-8")) as editor:
        benchmark(editor, args.engines, args.repeats, args.seconds)
