#!/usr/bin/env python3
"""The client's own Meta ads: find their page, pull every ad, rank by days live.

  pull_client_ads.py find "<brand name>"             -> candidate Facebook pages (id, name, likes, ig) to pick from
  pull_client_ads.py pull <client_dir> <page_id>      -> <client_dir>/client_ads.json
client_ads.json: {page_id, page_name, n_active, n_total_seen, n_stopped, earliest_start,
                  active: [rows sorted by days live, longest first], stopped_longest: [top 10 stopped by run length]}
Rows use the same shape as pull_ads.py (so they can go into selected.json with relation "Client's own").
Cost: ~$0.002 per call via treg (1 search + up to 6 pages).
"""
import json, subprocess, sys, pathlib, datetime

sys.path.insert(0, str(pathlib.Path(__file__).parent))
from pull_ads import flatten  # noqa: E402

TODAY = datetime.date.today()


def call(endpoint, **q):
    cmd = ["treg", "--json", "call", endpoint] + [a for k, v in q.items() for a in ("--query", f"{k}={v}")]
    d = json.loads(subprocess.run(cmd, capture_output=True, text=True).stdout)
    if d["_treg"]["http_status"] != 200:
        sys.exit(f"treg error {d['_treg']}: {str(d['result'])[:200]}")
    return d["result"]


def pages(page_id, status, max_pages):
    out, cursor = [], None
    for _ in range(max_pages):
        q = {"pageId": page_id, "status": status, "country": "ALL"}
        if cursor:
            q["cursor"] = cursor
        r = call("scrapecreators.x.v1-facebook-adlibrary-company-ads", **q)
        out += r.get("results") or r.get("searchResults") or []
        cursor = r.get("cursor")
        if not cursor:
            break
    return out


def main():
    if sys.argv[1] == "find":
        r = call("scrapecreators.x.v1-facebook-adlibrary-search-companies", query=sys.argv[2])
        for p in (r.get("searchResults") or r.get("results") or [])[:10]:
            print(json.dumps({k: p.get(k) for k in ("page_id", "name", "likes", "ig_username", "ig_followers", "category", "page_alias")}))
        return
    c, page_id = pathlib.Path(sys.argv[2]), sys.argv[3]
    active = pages(page_id, "ACTIVE", 4)
    allads = pages(page_id, "ALL", 3)
    rows = {}
    for a in active + allads:
        r = flatten(a, "client page", "Client's own")
        r["is_active"] = bool(a.get("is_active"))
        end = datetime.date.fromtimestamp(a["end_date"]) if a.get("end_date") else None
        if r["start"] and end and not r["is_active"]:
            r["days_live"] = (end - datetime.date.fromisoformat(r["start"])).days  # run length for stopped ads
        r["media"] = "video" if (r["video_hd"] or r["video_sd"]) else "image"
        rows.setdefault(r["ad_id"], r)
    rs = list(rows.values())
    act = sorted([r for r in rs if r["is_active"]], key=lambda r: -(r["days_live"] or 0))
    stopped = sorted([r for r in rs if not r["is_active"]], key=lambda r: -(r["days_live"] or 0))
    starts = [r["start"] for r in rs if r["start"]]
    out = {"page_id": page_id, "page_name": (rs[0]["page_name"] if rs else ""), "snapshot": TODAY.isoformat(),
           "n_active": len(act), "n_total_seen": len(rs), "n_stopped": len(stopped),
           "earliest_start": min(starts) if starts else None, "active": act, "stopped_longest": stopped[:10]}
    (c / "client_ads.json").write_text(json.dumps(out, indent=1))
    print(f"{out['page_name']}: {len(act)} active, {len(stopped)} stopped seen; longest active "
          f"{act[0]['days_live'] if act else 0}d")


if __name__ == "__main__":
    main()
