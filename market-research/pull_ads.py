#!/usr/bin/env python3
"""Pull active Meta video ads for a list of keyword searches via treg.

usage: pull_ads.py <client_dir> <queries.json>
queries.json: [{"q": "mca leads", "relation": "Direct competitor"}, ...]
Writes <client_dir>/raw/s_<slug>.json per query (cached) and <client_dir>/ads.json (deduped, flattened).
"""
import json, os, re, subprocess, sys, datetime, pathlib

ENDPOINT = "scrapecreators.x.v1-facebook-adlibrary-search-ads"
TODAY = datetime.date.fromisoformat(os.environ["MP_TODAY"]) if os.environ.get("MP_TODAY") else datetime.date.today()   # MP_TODAY pins the date for the offline demo


def slug(s):
    return re.sub(r"[^a-z0-9]+", "_", s.lower()).strip("_")


def search(raw_dir, q, pages):
    out, cursor = [], None
    for p in range(pages):
        f = raw_dir / f"s_{slug(q)}_p{p}.json"
        if not f.exists():
            cmd = ["treg", "--json", "call", ENDPOINT, "--query", f"query={q}", "--query", "country=US",
                   "--query", "media_type=VIDEO", "--query", "status=ACTIVE"]
            if cursor:
                cmd += ["--query", f"cursor={cursor}"]
            res = subprocess.run(cmd, capture_output=True, text=True)
            d = json.loads(res.stdout)
            if d["_treg"]["http_status"] != 200:
                print("  fail", q, d["_treg"], file=sys.stderr)
                break
            f.write_text(json.dumps(d))
        d = json.loads(f.read_text())
        r = d["result"]
        out += r.get("searchResults") or []
        cursor = r.get("cursor")
        if not cursor:
            break
    return out


def flatten(a, q, relation):
    s = a["snapshot"]
    card = (s.get("cards") or [{}])[0]
    vid = (s.get("videos") or [{}])[0] if s.get("videos") else {}
    body = (s.get("body") or {}).get("text") if isinstance(s.get("body"), dict) else s.get("body")
    start = datetime.date.fromtimestamp(a["start_date"]) if a.get("start_date") else None
    return {
        "ad_id": a["ad_archive_id"],
        "page_id": a["page_id"],
        "page_name": s.get("page_name") or a.get("page_name"),
        "page_categories": s.get("page_categories"),
        "start": start.isoformat() if start else None,
        "days_live": (TODAY - start).days if start else None,
        "collation_count": a.get("collation_count"),
        "platforms": a.get("publisher_platform"),
        "body": body or card.get("body"),
        "title": s.get("title") or card.get("title"),
        "link_url": s.get("link_url") or card.get("link_url"),
        "cta": s.get("cta_text") or card.get("cta_text"),
        "video_hd": vid.get("video_hd_url") or card.get("video_hd_url"),
        "video_sd": vid.get("video_sd_url") or card.get("video_sd_url"),
        "thumb": vid.get("video_preview_image_url") or card.get("video_preview_image_url"),
        "library_url": f"https://www.facebook.com/ads/library/?id={a['ad_archive_id']}",
        "queries": [q],
        "relation": relation,
    }


def main():
    client_dir = pathlib.Path(sys.argv[1])
    queries = json.loads(pathlib.Path(sys.argv[2]).read_text())
    raw = client_dir / "raw"
    raw.mkdir(parents=True, exist_ok=True)
    ads = {}
    for item in queries:
        rows = search(raw, item["q"], item.get("pages", 2))
        print(f"{item['q']!r}: {len(rows)}", file=sys.stderr)
        for a in rows:
            r = flatten(a, item["q"], item["relation"])
            if not (r["video_hd"] or r["video_sd"]):
                continue
            if r["ad_id"] in ads:
                ads[r["ad_id"]]["queries"].append(item["q"])
            else:
                ads[r["ad_id"]] = r
    out = sorted(ads.values(), key=lambda r: -(r["days_live"] or 0))
    (client_dir / "ads.json").write_text(json.dumps(out, indent=1))
    print(f"{len(out)} unique video ads, {len({r['page_id'] for r in out})} advertisers", file=sys.stderr)


if __name__ == "__main__":
    main()
