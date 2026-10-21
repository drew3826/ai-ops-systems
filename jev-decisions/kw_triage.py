#!/usr/bin/env python3
"""Sort a keyword list for the agency's search ads / SEO before anyone reads it.

    kw_triage.py keywords.txt|keywords.csv [--col keyword] [--out triage.csv]

Asks Jev (task kw_intent) for each keyword's intent and writes a CSV: keyword, intent, confidence, negative, status.
  status act     intent confidence >= 0.8 (98% right on 2026-11-06 calibration, ~60% of keywords)
  status review  everything else: Claude (search-researcher) decides these
  negative yes   intent is creator_or_job / diy_or_tool / irrelevant at >= 0.8, or the keyword names northwind
                 (Jev's own `negative` answer was too unsure to use: 72% fell in review). Competitor brands are not
                 negatives here: whether to bid on them is a strategy call.
Calibration notes: jev/calib/kw_intent-2026-11-06.md. Cost ~$0.00004 per keyword.
"""
import argparse, csv, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from jev import run_many  # noqa: E402

NEG_INTENTS = {"creator_or_job", "diy_or_tool", "irrelevant"}
NEVER = re.compile(r"north\s*wind", re.I)          # never target our own client's brand name; always a negative


def load(path, col):
    p = Path(path)
    if p.suffix == ".csv":
        with open(p, newline="") as f:
            rows = list(csv.DictReader(f))
        key = col if col in rows[0] else next(iter(rows[0]))
        return [r[key].strip() for r in rows if r.get(key, "").strip()]
    return [l.strip() for l in p.read_text().splitlines() if l.strip()]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("file"); ap.add_argument("--col", default="keyword"); ap.add_argument("--out")
    a = ap.parse_args()
    kws = list(dict.fromkeys(load(a.file, a.col)))
    res = run_many("kw_intent", [{"id": str(i), "state": k} for i, k in enumerate(kws)])
    out = []
    for k, r in zip(kws, res):
        if "error" in r:
            out.append([k, "", "", "yes" if NEVER.search(k) else "", "review"]); continue
        d = r["decisions"]["intent"]
        sure = d["status"] == "act"
        neg = NEVER.search(k) or (sure and d["value"] in NEG_INTENTS)
        out.append([k, d["value"], f"{d['confidence']:.2f}", "yes" if neg else "no",
                    "act" if sure or NEVER.search(k) else "review"])
    f = open(a.out, "w", newline="") if a.out else sys.stdout
    w = csv.writer(f); w.writerow(["keyword", "intent", "confidence", "negative", "status"]); w.writerows(out)
    n = len(out); acts = sum(r[4] == "act" for r in out); negs = sum(r[3] == "yes" for r in out)
    print(f"{n} keywords: {acts} decided, {n - acts} for review, {negs} negatives", file=sys.stderr)


if __name__ == "__main__":
    main()
