"""Write visible paragraphs using the editor renderer and check the combined edit."""

from shorten import ORIGINALS, WORK, READER, check, checked, encode, html, read_plan, runtime, save
import argparse
import json
import subprocess
import re
import time


def restore_binders(before, after):
    """Reuse the spelling of the outer variables when a printed name is ambiguous."""
    declaration = re.compile(r"^Let (\w+(?:, \w+)*) be (?:arbitrary|such that)")
    old, new = declaration.match(before), declaration.match(after)
    if not old or not new:
        return after
    target = old[1].split(", ")
    source = new[1].split(", ")
    if target == source or len(target) != len(source):
        return after
    already = set(re.findall(r"\w+", after))
    for i, token in enumerate(target):
        if token in already:
            name = token + "₁"
            while name in already or name in target:
                name += "₁"
            target[i] = name
    mapping = dict(zip(source, target))
    rendered = re.sub(r"\b\w+\b", lambda m: mapping.get(m[0], m[0]), after)
    final = re.search(r" (Conclude for any [^.]+\. QED\.)$", before)
    if final and not re.search(r" Conclude for any [^.]+\. QED\.$", rendered):
        rendered = re.sub(r" QED\.$", lambda m: final[0], rendered)
    return rendered


def collect(name, alternatives=(), original_binders=False):
    src = ORIGINALS / (name + ".ada")
    path = WORK / "candidates" / (name + ".json")
    p = json.loads((WORK / "plans" / path.name).read_text())
    text = src.read_text()
    h = re.match(r"^(?:// @.*\n)+", text)[0]
    assert text[len(h) :] == p["source"]
    targets = {b["unit"]: b for b in p["blocks"]}
    drafts = json.loads(path.read_text()) if path.exists() else []
    if alternatives:
        stamps = {d["stamp"]: d for d in drafts}
        for stamp in alternatives:
            (d,) = json.loads((WORK / ("alternative-" + stamp + ".json")).read_text())
            assert d["stamp"] == stamp and d["excluded"] in stamps
            stamps[stamp] = d
        drafts = list(stamps.values())
        path = WORK / "alternatives" / "candidates" / path.name
        save(path, drafts)
    edits = []
    if drafts:
        written = json.loads(subprocess.check_output(["node", str(READER), str(src), str(path)]))
        for d, w in zip(drafts, written):
            unit = d["unit"]
            b = targets[unit]
            assert b["stamp"] == d["stamp"] and unit == w["unit"]
            if not w.get("newProof") or not w["strategy"] or "@" in w["newProof"]:
                print(name, "not rendered", d["stamp"], w.get("error"), flush=True)
                continue
            if w["newProof"].count("\n") != b["last"] - b["first"]:
                print(name, "line count changed", d["stamp"], flush=True)
                continue
            if original_binders:
                w["newProof"] = restore_binders(b["oldProof"], w["newProof"])
            record = {k: d[k] for k in ("unit", "stamp", "engine", "before", "after", "value")}
            if "excluded" in d:
                record["excluded"] = d["excluded"]
            record.update(newProof=w["newProof"], oldProof=b["oldProof"], strategy=w["strategy"])
            edits.append(record)
    return p, h, targets, edits


def apply(name, p, h, targets, edits, dest):
    lines = p["source"].split("\n")
    headers = h.splitlines()
    proofs = json.loads(headers[-1][14:])
    assert headers[-1].startswith("// @proofs v1 ")
    for record in edits:
        b = targets[record["unit"]]
        first, last = b["first"], b["last"]
        assert "\n".join(lines[first : last + 1]) == record["oldProof"]
        lines[first : last + 1] = record["newProof"].split("\n")
        for n in p["numbers"][b["begin"] : b["link"] + 1]:
            proofs.get("replayLines", {}).pop(str(n), None)
    headers[-1] = "// @proofs v1 " + encode(proofs)
    dest.parent.mkdir(parents=True, exist_ok=True)
    dest.write_text("\n".join(headers + lines))


def validate(e, name, p, h, targets, edits):
    work = WORK / "staging" / (name + ".ada")
    while edits:
        apply(name, p, h, targets, edits, work)
        q = read_plan(work)
        cache, rows, errors = check(e, q)
        blocks = {b["unit"]: b for b in q["blocks"]}
        reject = set()
        for rec in edits:
            b = blocks.get(rec["unit"])
            if not b or rec["stamp"] != b["stamp"]:
                reject.add(rec["unit"])
                continue
            group = rows[b["begin"] : b["link"] + 1]
            score = group[0].get("proofCost")
            if (
                not all(checked(r) for r in group)
                or not score
                or score != rec["after"]
                or rows[b["head"]].get("value") != rec["value"]
                or any(
                    r.get("saturation")
                    or r.get("uniformity")
                    or r.get("expressionStructure", {}).get("saturated") is False
                    for r in group
                )
            ):
                reject.add(rec["unit"])
            else:
                rec["after"] = score
                rec["strategy"].update(deductions=score[0], depthSum=score[1])
        if not errors and not reject:
            break
        print(name, "retry", sorted(reject), errors[:5], flush=True)
        if not reject:
            # A later saved replay may depend on the previous local names.
            # Leave its prefix untouched and retry just the later changes.
            start = errors[0][0]
            reject = {r["unit"] for r in edits if blocks[r["unit"]]["head"] <= start}
            if not reject:
                raise ValueError("Original prefix no longer verifies")
        edits = [rec for rec in edits if rec["unit"] not in reject]
    return edits


if __name__ == "__main__":
    a = argparse.ArgumentParser()
    a.add_argument("names", nargs="+")
    a.add_argument("--preview", action="store_true")
    a.add_argument("--alternatives", nargs="*")
    a.add_argument("--original-binders", action="store_true")
    options = a.parse_args()
    for name in options.names:
        t = time.monotonic()
        p, h, targets, edits = collect(name, options.alternatives, options.original_binders)
        if not options.preview:
            print(name, "checking", len(edits), "candidate paragraphs", flush=True)
            with runtime(html, kernel="60") as e:
                edits = validate(e, name, p, h, targets, edits)
        home = (
            WORK / "preview"
            if options.preview
            else WORK / "alternatives"
            if options.alternatives
            else WORK
        )
        apply(name, p, h, targets, edits, home / "revised" / (name + ".ada"))
        save(home / "changes" / (name + ".json"), edits)
        print(
            name,
            "edited",
            len(edits),
            "saved",
            sum(r["before"][0] - r["after"][0] for r in edits),
            round(time.monotonic() - t, 2),
            flush=True,
        )
