"""Summarize completed engine attempts from the original shortening logs."""

from collections import Counter, defaultdict
import json
import re

from shorten import ORIGINALS, WORK, save


def coverage():
    # A proof targeted with different time limits or engines counts only once.
    attempts = defaultdict(Counter)
    targets = defaultdict(set)
    statuses = defaultdict(Counter)
    carry = defaultdict(set)
    for path in (WORK / "logs").glob("*"):
        if not path.is_file():
            continue
        for line in path.read_text().splitlines():
            run = re.fullmatch(r"(\w+) [\d.]+ ([\d.]+) \d+ -> (?:None|\d+) (\{.*\})", line)
            removed = re.fullmatch(r"(\w+) ([\d.]+) without [\d.]+ .* (\{.*\})", line)
            if not run and not removed:
                continue
            name, stamp, raw = (run or removed).groups()
            for engine, pair in json.loads(raw).items():
                attempts[name][engine] += 1
                value = pair[1] if run else pair
                outcome = (
                    "proof"
                    if isinstance(value, list)
                    else "timeout"
                    if value.startswith("Time limit reached")
                    else "noProof"
                )
                statuses[name][outcome] += 1
            targets[name].add(stamp)
            if path.name in ("share2", "share3") or path.name.startswith("repeat"):
                carry[name].add(stamp)
    groups = {}
    for src in sorted(ORIGINALS.glob("*.ada")):
        name = src.stem
        p = json.loads((WORK / "plans" / (name + ".json")).read_text())
        duplicate = {}
        for b in p["blocks"]:
            uses = [
                s.strip()
                for s in p["lines"][b["begin"] : b["link"]]
                if s.strip().lower().startswith("conclude by @")
            ]
            n = len(uses) - len(set(uses))
            if n:
                duplicate[b["stamp"]] = n
        repeats = set(duplicate)
        multiple = {k for k, v in duplicate.items() if v >= 2}
        groups[name] = dict(
            blocks=len(p["blocks"]),
            targeted=len(targets[name]),
            attempts=sum(attempts[name].values()),
            **statuses[name],
            repeated=len(repeats),
            seenRepeated=len(repeats & targets[name]),
            sharedRepeated=len(repeats & carry[name]),
            multiple=len(multiple),
            seenMultiple=len(multiple & targets[name]),
            sharedMultiple=len(multiple & carry[name]),
            engines=dict(attempts[name]),
        )
    totals = Counter()
    for k, v in groups.items():
        totals.update({key: n for key, n in v.items() if key != "engines"})
        print(
            k,
            v["blocks"],
            v["targeted"],
            v["attempts"],
            v["seenRepeated"],
            v["repeated"],
            v["sharedMultiple"],
            v["multiple"],
        )
    print("TOTAL", dict(totals))
    save(WORK / "coverage.json", dict(overall=dict(totals), theories=groups))


if __name__ == "__main__":
    coverage()
