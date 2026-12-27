"""Compare unhinted proofs in contexts omitting one earlier result."""

from shorten import WORK, runtime, html, check, trial, encode, save
import argparse
import json
import time


def compare(name, pairs, seconds):
    p = json.loads((WORK / "plans" / (name + ".json")).read_text())
    blocks = {b["stamp"]: b for b in p["blocks"]}
    path = WORK / "candidates" / (name + ".json")
    proposals = json.loads(path.read_text())
    winners = {x["stamp"]: x for x in proposals}
    with runtime(html, kernel="60") as e:
        t = time.monotonic()
        cache, rows, bad = check(e, p)
        if bad:
            raise ValueError(bad[0])
        for prior, stamp in pairs:
            b, skip = blocks[stamp], blocks[prior]
            lines = p["lines"][: b["begin"]]
            lines[skip["head"] : skip["link"] + 1] = [""] * (skip["link"] - skip["head"] + 1)
            cache.saturated_search = cache.uniform_search = False
            cache.badge_injection = None
            cache.structure_replay = p["replayLines"]
            cache.search_lines = set()
            cache.restart_at = skip["head"]
            e.run_document(
                lines, p["numbers"][: len(lines)], False, imports=p["imports"], seconds=0, cache=cache
            )
            assert not {skip["number"], skip["label"]}.intersection(cache.run.frame.refs)
            cost = rows[b["begin"]]["proofCost"]
            e.ada._Exp, e.ada._notebook, e.ada._expNo = (
                cache.registry,
                cache.notebook,
                cache.run.expno,
            )
            best = None
            report = {}
            for engine in ("leo", "tess", "anna", "jake", "iris", "lisa", "cole"):
                output, problem = trial(e, cache, p, b, engine, seconds)
                report[engine] = output[0] if output else problem[:40]
                if not output:
                    continue
                after, row, value = output
                if (
                    not row.get("economy")
                    or value != rows[b["head"]]["value"]
                    or best
                    and best["after"] <= after
                ):
                    continue
                best = dict(
                    stamp=stamp,
                    unit=b["unit"],
                    value=value,
                    before=cost,
                    after=after,
                    result=row,
                    engine=engine,
                    excluded=prior,
                )
            print(
                name,
                stamp,
                "without",
                prior,
                cost,
                "->",
                best and best["after"],
                round(time.monotonic() - t, 2),
                encode(report),
                flush=True,
            )
            if best:
                save(WORK / ("alternative-" + stamp + ".json"), [best])
                if best["after"][0] < cost[0]:
                    winners[stamp] = best
                    save(path, list(winners.values()))
            # Only the original checked prefix can be shared with another trial.
            cache.run.undo(min(skip["head"], b["head"]))


if __name__ == "__main__":
    g = argparse.ArgumentParser()
    g.add_argument("name")
    g.add_argument("pairs", nargs="+")
    g.add_argument("--seconds", type=float, default=1.4)
    a = g.parse_args()
    compare(a.name, [p.split(",") for p in a.pairs], a.seconds)
