#!/usr/bin/env python3
"""Check a Jev task against past work where we know the right answer, and pick thresholds.

    calibrate.py TASK labelled.jsonl [--workers 8] [--no-shuffle]
    calibrate.py --replay stored.jsonl [TASK]          offline: no API call, no key

--replay recomputes accuracy and the coverage-vs-accuracy table from stored predictions plus labels.
Replay lines: {"id", "labels": {qid: answer}, "answers": {qid: <raw Jev answer>}}; an optional first line
{"_meta": {"task": "take_segment", ...}} names the task. Reorder-flip counts need a second live pass,
so they are skipped in replay.

labelled.jsonl lines: {"id": ..., "state": ..., "labels": {qid: answer}}
    choice -> option name, score -> level int, noul -> true/false
Runs the set twice (as written, and with choice options shuffled) to catch
first-option bias. Writes calib/<task>-<date>.md and prints it.

For each labelled question it reports overall accuracy, how often the answer
flips when options are reordered, and for each threshold: how many items Jev
would decide alone (coverage) and how accurate those are. Pick the lowest
threshold whose accuracy matches what we need, then set it in tasks/<task>.json.
"""
import argparse, collections, json, sys
from datetime import date
from pathlib import Path

from jev import HERE, load_task, run_many

CONF_STEPS = [0.0, 0.3, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95]
NOUL_BANDS = [(0.5, 0.5), (0.6, 0.4), (0.7, 0.3), (0.8, 0.2), (0.9, 0.1)]


def value(ans):
    if ans["type"] == "choice":
        return ans["choice"]
    if ans["type"] == "score":
        return int(max(ans["probabilities"], key=ans["probabilities"].get))
    return ans["noul"]


def correct(ans, label):
    if ans["type"] == "noul":
        return (ans["noul"] >= 0.5) == bool(label)
    return value(ans) == label


def main():
    p = argparse.ArgumentParser()
    p.add_argument("task", nargs="?"); p.add_argument("labelled", nargs="?")
    p.add_argument("--workers", type=int, default=8)
    p.add_argument("--no-shuffle", action="store_true")
    p.add_argument("--replay", help="stored predictions + labels (jsonl); runs offline")
    a = p.parse_args()

    if a.replay:
        lines = [json.loads(l) for l in Path(a.replay).read_text().splitlines() if l.strip()]
        meta = lines[0].get("_meta", {}) if lines and "_meta" in lines[0] else {}
        rows = [l for l in lines if "_meta" not in l]
        a.task = a.task or meta.get("task")
        if not a.task:
            sys.exit("replay file has no _meta.task; pass the task name")
        task = load_task(a.task)
        items = [{"id": r["id"], "labels": r["labels"], "state": ""} for r in rows]
        base = [{"answers": r["answers"]} for r in rows]
        shuf = None
        if meta.get("note"):
            print(f"[{meta['note']}]\n")
    else:
        if not (a.task and a.labelled):
            sys.exit("usage: calibrate.py TASK labelled.jsonl  |  calibrate.py --replay stored.jsonl")
        task = load_task(a.task)
        items = [json.loads(l) for l in Path(a.labelled).read_text().splitlines() if l.strip()]
        base = run_many(a.task, items, a.workers)
        has_choice = any(q["type"] == "choice" for q in task["questions"].values())
        shuf = run_many(a.task, items, a.workers, seed=7) if has_choice and not a.no_shuffle else None

    out = [f"# Calibration: {a.task} ({'replay of stored predictions' if a.replay else date.today()})", "",
           f"{len(items)} labelled items · model {task.get('model', 'jev-1.13.0')}", ""]
    errors = [r for r in base if "error" in r]
    if errors:
        out.append(f"**{len(errors)} calls failed**: {errors[0]['error'][:200]}\n")

    if not a.replay:
        usage = sum((r.get("usage") or {}).get("input_tokens", 0) for r in base)
        out.append(f"Input tokens for one pass: {usage:,} (≈ ${usage * 0.042 / 1e6:.4f})\n")

    for qid, q in task["questions"].items():
        rows = [(it, r) for it, r in zip(items, base)
                if "error" not in r and qid in it.get("labels", {})]
        if not rows:
            continue
        n = len(rows)
        acc = sum(correct(r["answers"][qid], it["labels"][qid]) for it, r in rows) / n
        out += [f"## {qid} ({q['type']})", "", f"Accuracy with no threshold: **{acc:.0%}** of {n}", ""]

        if shuf:
            pairs = [(r["answers"][qid], s["answers"][qid]) for (it, r), s in
                     zip([(it, r) for it, r in zip(items, base)], shuf)
                     if "error" not in r and "error" not in s and qid in it.get("labels", {})]
            flips = sum(value(x) != value(y) if x["type"] != "noul" else (x["noul"] >= .5) != (y["noul"] >= .5)
                        for x, y in pairs)
            out.append(f"Answer changed when options were reordered: {flips}/{len(pairs)}\n")

        if q["type"] == "noul":
            out += ["| yes ≥ / no ≤ | decided alone | accuracy of those |", "|---|---|---|"]
            for yes, no in NOUL_BANDS:
                dec = [(it, r) for it, r in rows if not (no < r["answers"][qid]["noul"] < yes)]
                ok = sum(correct(r["answers"][qid], it["labels"][qid]) for it, r in dec)
                out.append(f"| {yes} / {no} | {len(dec)}/{n} ({len(dec)/n:.0%}) | "
                           f"{(ok/len(dec)) if dec else 0:.0%} |")
        else:
            out += ["| min confidence | decided alone | accuracy of those |", "|---|---|---|"]
            for t in CONF_STEPS:
                dec = [(it, r) for it, r in rows if (r["answers"][qid].get("confidence") or 0) >= t]
                ok = sum(correct(r["answers"][qid], it["labels"][qid]) for it, r in dec)
                out.append(f"| {t} | {len(dec)}/{n} ({len(dec)/n:.0%}) | {(ok/len(dec)) if dec else 0:.0%} |")
            conf = collections.Counter((it["labels"][qid], value(r["answers"][qid])) for it, r in rows
                                       if not correct(r["answers"][qid], it["labels"][qid]))
            if conf:
                out += ["", "Most common mistakes (expected → Jev):"]
                out += [f"- {e} → {g}: {c}" for (e, g), c in conf.most_common(6)]

        wrong = [(it, r) for it, r in rows if not correct(r["answers"][qid], it["labels"][qid])]
        if wrong:
            out += ["", "Examples it got wrong:"]
            for it, r in wrong[:5]:
                s = it["state"] if isinstance(it["state"], str) else json.dumps(it["state"])
                tail = f": {s[:140]!r}" if s else ""
                out.append(f"- `{it.get('id')}` expected {it['labels'][qid]!r}, got "
                           f"{value(r['answers'][qid])!r}{tail}")
        out.append("")

    report = "\n".join(out)
    if a.replay:
        print(report)
        return
    d = HERE / "calib"; d.mkdir(exist_ok=True)
    (d / f"{a.task}-{date.today()}.md").write_text(report)
    (d / f"{a.task}-{date.today()}.jsonl").write_text(
        "\n".join(json.dumps({"id": it.get("id"), "labels": it.get("labels"), "result": r}) for it, r in zip(items, base)) + "\n")
    print(report)


if __name__ == "__main__":
    sys.exit(main())
