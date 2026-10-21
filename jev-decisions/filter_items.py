#!/usr/bin/env python3
"""Filter and rank scraped items with Jev before anyone reads them (treg results, posts, ads, jobs, SERPs).

    filter_items.py items.json|items.jsonl --topic "US DTC brands asking for UGC creators" \
        [--rule "US-based; a brand, not an agency; posted in the last 30 days"] \
        [--fields title,text,company,headline] [--path data.items] [--out filtered.json] [--top 15]

items.json may be a list, or an object whose list sits at --path (dot path). Each item is sent with only
--fields (default: every string field, trimmed to 800 chars). Output (stdout or --out):
  {"keep": [...sorted best first...], "review": [...], "drop": [...]}  each item gets a "_jev" block.
Drop = meets_rule <= 0.15, or relevance level 0 at confidence >= 0.8. Keep = meets_rule >= 0.8.
Everything else is review. Uses task scrape_filter (uncalibrated: drops are cautious). Cost: ~$0.00004/item.
"""
import argparse, json, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from jev import run_many  # noqa: E402


def load(path, dot):
    p = Path(path)
    if p.suffix == ".jsonl":
        return [json.loads(l) for l in p.read_text().splitlines() if l.strip()]
    d = json.loads(p.read_text())
    for k in (dot.split(".") if dot else []):
        d = d[k]
    if not isinstance(d, list):
        sys.exit("items are not a list; pass --path to the list")
    return d


def slim(item, fields):
    if fields:
        return {f: item.get(f) for f in fields if item.get(f) not in (None, "", [])}
    return {k: v[:800] for k, v in item.items() if isinstance(v, str) and v and not v.startswith("http")}


def main():
    p = argparse.ArgumentParser()
    p.add_argument("items"); p.add_argument("--topic", required=True); p.add_argument("--rule")
    p.add_argument("--fields"); p.add_argument("--path"); p.add_argument("--out"); p.add_argument("--top", type=int)
    p.add_argument("--workers", type=int, default=8)
    a = p.parse_args()
    items = load(a.items, a.path)
    fields = a.fields.split(",") if a.fields else None
    reqs = [{"id": i, "state": {"topic": a.topic, **({"keep_rule": a.rule} if a.rule else {}), "item": slim(it, fields)}}
            for i, it in enumerate(items)]
    res = run_many("scrape_filter", reqs, a.workers)
    out = {"keep": [], "review": [], "drop": []}
    for it, r in zip(items, res):
        if "error" in r:
            out["review"].append({**it, "_jev": {"error": r["error"][:120]}}); continue
        rel, rule, spam = r["decisions"]["relevance"], r["decisions"]["meets_rule"], r["decisions"]["seller_or_spam"]
        j = {"relevance": round(rel["value"], 2), "relevance_conf": round(rel["confidence"], 2),
             "meets_rule": round(rule["value"], 2), "seller_or_spam": round(spam["value"], 2)}
        if rule["status"] == "no" or (rel["level"] == "0" and rel["confidence"] >= 0.8):
            g = "drop"
        elif rule["status"] == "yes":
            g = "keep"
        else:
            g = "review"
        out[g].append({**it, "_jev": j})
    for g in out:
        out[g].sort(key=lambda x: -(x["_jev"].get("meets_rule", 0) + x["_jev"].get("relevance", 0) / 4))
    if a.top:
        out["keep"] = out["keep"][:a.top]
    print(f"{len(items)} items: {len(out['keep'])} keep, {len(out['review'])} review, {len(out['drop'])} drop", file=sys.stderr)
    txt = json.dumps(out, indent=1, ensure_ascii=False)
    Path(a.out).write_text(txt) if a.out else print(txt)


if __name__ == "__main__":
    main()
