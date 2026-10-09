#!/usr/bin/env python3
"""Token usage of a Claude Code session (+ its subagents), per model, from the transcript on disk.

usage: python3 token_usage.py <session-id | path.jsonl> [--ads N] [--since ISO] [--until ISO] [--label TEXT] [--log FILE]
  --ads N            divide by N ads (per-ad numbers)
  --since/--until    only count messages in this time window (UTC ISO, e.g. 2026-10-20T15:00) to isolate one batch
  --log FILE         append the result as one JSON line (for before/after comparison)

Counts each API message once (streamed chunks repeat the same usage). "Weighted" = input-equivalent tokens using
Anthropic's usual price ratios (cache read 0.1x, cache write 1.25x, output 5x input): a model-independent cost proxy.
"""
import argparse, json, sys
from collections import defaultdict
from pathlib import Path

ROOT = Path.home() / ".claude/projects"
W = {"input": 1.0, "cache_write": 1.25, "cache_read": 0.1, "output": 5.0}


def files_for(sid):
    p = Path(sid)
    if p.suffix == ".jsonl" and p.exists():
        main = p
    else:
        main = next(ROOT.glob(f"*/{sid}.jsonl"))
    return [main] + sorted((main.with_suffix("") / "subagents").glob("**/*.jsonl"))


def tally(files, since=None, until=None):
    seen, by = set(), defaultdict(lambda: defaultdict(int))
    for f in files:
        for line in f.open():
            try:
                e = json.loads(line)
            except ValueError:
                continue
            m = e.get("message") or {}
            u = m.get("usage")
            if e.get("type") != "assistant" or not u:
                continue
            ts = e.get("timestamp", "")
            if (since and ts < since) or (until and ts > until):
                continue
            key = m.get("id") or e.get("uuid")
            if key in seen:
                continue
            seen.add(key)
            d = by[m.get("model", "?")]
            d["calls"] += 1
            d["input"] += u.get("input_tokens", 0)
            d["cache_write"] += u.get("cache_creation_input_tokens", 0)
            d["cache_read"] += u.get("cache_read_input_tokens", 0)
            d["output"] += u.get("output_tokens", 0)
    return by


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("session")
    ap.add_argument("--ads", type=int, default=1)
    ap.add_argument("--since")
    ap.add_argument("--until")
    ap.add_argument("--label", default="")
    ap.add_argument("--log")
    a = ap.parse_args()
    files = files_for(a.session)
    by = tally(files, a.since, a.until)
    tot = defaultdict(int)
    print(f"{a.label or a.session}  ({len(files) - 1} subagent transcripts)")
    print(f"  {'model':22s} {'calls':>6s} {'input':>9s} {'cache_wr':>10s} {'cache_rd':>12s} {'output':>9s} {'weighted':>11s}")
    for model, d in sorted(by.items()):
        wt = sum(d[k] * W[k] for k in W)
        d["weighted"] = round(wt)
        for k, v in d.items():
            tot[k] += v
        print(f"  {model:22s} {d['calls']:6d} {d['input']:9,d} {d['cache_write']:10,d} {d['cache_read']:12,d} {d['output']:9,d} {wt:11,.0f}")
    print(f"  {'TOTAL':22s} {tot['calls']:6d} {tot['input']:9,d} {tot['cache_write']:10,d} {tot['cache_read']:12,d} {tot['output']:9,d} {tot['weighted']:11,d}")
    if a.ads > 1:
        print(f"  per ad ({a.ads}): {tot['calls'] / a.ads:.0f} calls, {tot['weighted'] / a.ads:,.0f} weighted, {tot['output'] / a.ads:,.0f} output")
    if a.log:
        with open(a.log, "a") as f:
            f.write(json.dumps({"label": a.label, "session": a.session, "since": a.since, "until": a.until, "ads": a.ads,
                                "total": dict(tot), "by_model": {k: dict(v) for k, v in by.items()}}) + "\n")


if __name__ == "__main__":
    main()
