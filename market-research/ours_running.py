#!/usr/bin/env python3
"""Are our ads still running? Match each client's LIVE Meta ads (public Ad Library) against the finals we delivered.

  ours_running.py pages            find each Client Finals client's Facebook page -> ours/pages.json (+ ours/pages_review.json)
  ours_running.py pull             pull every active ad for each chosen page -> ours/live/<client>.json
  ours_running.py match            fingerprint finals + live ads, match -> ours/matches.json and ours/report.md

Fingerprints: 9x8 difference hash of the centre square of a frame (survives 9:16 -> 4:5 / 1:1 crops and re-encodes).
Video: 1 frame per second over the first 40 s. A live video matches a final when >= 3 of its frames are within
Hamming distance 10 of frames of that final. Image: one hash, match at distance <= 8.
"""
import json, os, re, subprocess, sys, pathlib, difflib, urllib.request, hashlib, datetime

MP = pathlib.Path(__file__).resolve().parent
OUT = MP / "ours"
FINALS = pathlib.Path(os.environ.get("FINALS_DIR", "~/client-finals")).expanduser()   # one folder per client, delivered MP4s inside
FF = os.environ.get("FFMPEG", "ffmpeg")
SKIP = set()
VID = {".mp4", ".mov", ".m4v"}
IMG = {".png", ".jpg", ".jpeg", ".webp"}
TODAY = datetime.date.today()


def treg(endpoint, **q):
    cmd = ["treg", "--json", "call", endpoint] + [a for k, v in q.items() for a in ("--query", f"{k}={v}")]
    d = json.loads(subprocess.run(cmd, capture_output=True, text=True).stdout)
    if d["_treg"]["http_status"] != 200:
        raise RuntimeError(f"treg {d['_treg']}: {str(d['result'])[:160]}")
    return d["result"]


def norm(s):
    return re.sub(r"[^a-z0-9]", "", (s or "").lower())


# ---------------- pages ----------------
def pages():
    OUT.mkdir(exist_ok=True)
    chosen, review = {}, {}
    for d in sorted(p for p in FINALS.iterdir() if p.is_dir() and p.name not in SKIP):
        try:
            res = treg("scrapecreators.x.v1-facebook-adlibrary-search-companies", query=d.name)
        except Exception as e:
            review[d.name] = {"error": str(e)}
            continue
        cands = [{k: p.get(k) for k in ("page_id", "name", "likes", "ig_username", "category")}
                 for p in (res.get("searchResults") or res.get("results") or [])[:8]]
        for c in cands:
            c["score"] = round(max(difflib.SequenceMatcher(None, norm(d.name), norm(c["name"])).ratio(),
                                   difflib.SequenceMatcher(None, norm(d.name), norm(c.get("ig_username"))).ratio()), 2)
        cands.sort(key=lambda c: (-c["score"], -(c.get("likes") or 0)))
        if cands and cands[0]["score"] >= 0.85 and (len(cands) == 1 or cands[1]["score"] < cands[0]["score"] - 0.1):
            chosen[d.name] = cands[0]
        else:
            review[d.name] = {"candidates": cands}
        print(d.name, "->", chosen.get(d.name, {}).get("name", "REVIEW"), flush=True)
    (OUT / "pages.json").write_text(json.dumps(chosen, indent=1))
    (OUT / "pages_review.json").write_text(json.dumps(review, indent=1))
    print(len(chosen), "pages chosen,", len(review), "to review")


# ---------------- pull ----------------
def media_of(a):
    s = a.get("snapshot") or {}
    vids, imgs = [], []
    for v in (s.get("videos") or []) + (s.get("cards") or []):
        u = v.get("video_sd_url") or v.get("video_hd_url")
        if u:
            vids.append(u)
        iu = v.get("original_image_url") or v.get("resized_image_url")
        if iu and not u:
            imgs.append(iu)
    for im in s.get("images") or []:
        u = im.get("original_image_url") or im.get("resized_image_url")
        if u:
            imgs.append(u)
    return vids, imgs


def pull():
    chosen = json.loads((OUT / "pages.json").read_text())
    (OUT / "live").mkdir(exist_ok=True)
    for client, pagelist in chosen.items():
      rows = []
      pagelist = pagelist if isinstance(pagelist, list) else [pagelist]
      for page in pagelist:
        cursor = None
        for _ in range(5):
            q = {"pageId": page["page_id"], "status": "ACTIVE", "country": "ALL"}
            if cursor:
                q["cursor"] = cursor
            try:
                r = treg("scrapecreators.x.v1-facebook-adlibrary-company-ads", **q)
            except Exception as e:
                print(client, "pull error", e)
                break
            for a in r.get("results") or r.get("searchResults") or []:
                vids, imgs = media_of(a)
                start = datetime.date.fromtimestamp(a["start_date"]) if a.get("start_date") else None
                s = a.get("snapshot") or {}
                rows.append({"ad_id": a.get("ad_archive_id"), "start": start.isoformat() if start else None,
                             "days_live": (TODAY - start).days if start else None, "videos": vids[:1], "images": imgs[:3],
                             "title": s.get("title") or ((s.get("cards") or [{}])[0].get("title")),
                             "body": (s.get("body") or {}).get("text") if isinstance(s.get("body"), dict) else s.get("body"),
                             "library_url": f"https://www.facebook.com/ads/library/?id={a.get('ad_archive_id')}"})
            cursor = r.get("cursor")
            if not cursor:
                break
      (OUT / "live" / f"{norm(client)}.json").write_text(json.dumps({"client": client, "page": {"name": " + ".join(p["name"] for p in pagelist)}, "ads": rows}, indent=1))
      print(client, len(rows), "active ads", flush=True)


# ---------------- fingerprints ----------------
def dhash_frames(path, video):
    vf = "crop='min(iw,ih)':'min(iw,ih)',scale=9:8,format=gray"
    cmd = [FF, "-v", "error"] + (["-t", "40"] if video else []) + ["-i", str(path)]
    cmd += ["-vf", ("fps=1," if video else "") + vf] + ([] if video else ["-frames:v", "1"]) + ["-f", "rawvideo", "-"]
    raw = subprocess.run(cmd, capture_output=True).stdout
    out = []
    for i in range(0, len(raw) - 71, 72):
        px = raw[i:i + 72]
        bits = 0
        for y in range(8):
            for x in range(8):
                bits = (bits << 1) | (px[y * 9 + x] > px[y * 9 + x + 1])
        if 8 <= bin(bits).count("1") <= 56:   # skip near-blank frames (solid colour, black)
            out.append(bits)
    return out


def ham(a, b):
    return bin(a ^ b).count("1")


def cached(url, kind):
    cdir = OUT / "cache"
    cdir.mkdir(exist_ok=True)
    f = cdir / (hashlib.md5(url.split("?")[0].encode()).hexdigest() + (".mp4" if kind == "v" else ".jpg"))
    if not f.exists():
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        f.write_bytes(urllib.request.urlopen(req, timeout=90).read())
    return f


def finals_prints(client):
    fp_file = OUT / "finals" / f"{norm(client)}.json"
    fp_file.parent.mkdir(exist_ok=True)
    if fp_file.exists():
        return json.loads(fp_file.read_text())
    prints = []
    for f in sorted((FINALS / client).rglob("*")):
        ext = f.suffix.lower()
        if ext in VID or ext in IMG:
            h = dhash_frames(f, ext in VID)
            if h:
                prints.append({"file": str(f.relative_to(FINALS)), "kind": "v" if ext in VID else "i", "h": h})
    fp_file.write_text(json.dumps(prints))
    return prints


def match():
    results = {}
    for lf in sorted((OUT / "live").glob("*.json")):
        live = json.loads(lf.read_text())
        client = live["client"]
        fins = finals_prints(client)
        fv = [f for f in fins if f["kind"] == "v"]
        fi = [f for f in fins if f["kind"] == "i"]
        hits = []
        for ad in live["ads"]:
            best = None
            try:
                if ad["videos"] and fv:
                    hs = dhash_frames(cached(ad["videos"][0], "v"), True)
                    for f in fv:
                        n = sum(1 for h in hs if min((ham(h, g) for g in f["h"]), default=99) <= 10)
                        if n >= 3 and (not best or n > best["frames"]):
                            best = {"final": f["file"], "frames": n, "of": len(hs)}
                for iu in ad["images"][:3] if (fi and not best) else []:
                    h = dhash_frames(cached(iu, "i"), False)
                    for f in fi:
                        d = min((ham(x, f["h"][0]) for x in h), default=99)
                        if d <= 8 and (not best or d < best.get("dist", 99)):
                            best = {"final": f["file"], "dist": d}
            except Exception as e:
                print(client, ad["ad_id"], "skip:", str(e)[:80])
            if best:
                hits.append({**ad, "match": best})
        results[client] = {"page": live["page"]["name"], "live_ads": len(live["ads"]),
                           "finals": len(fins), "ours_running": sorted(hits, key=lambda h: -(h["days_live"] or 0))}
        print(f"{client}: {len(hits)} of {len(live['ads'])} live ads are ours", flush=True)
    (OUT / "matches.json").write_text(json.dumps(results, indent=1))
    lines = [f"# Our ads still running (Meta Ad Library, {TODAY})", ""]
    lines.append("Counts are unique videos of ours. The ad library lists each copy of a video (ad sets, audiences, text variants) as a separate ad entry.")
    lines.append("")
    def uniq(r):
        return len({h["match"]["final"] for h in r["ours_running"]})
    for c, r in sorted(results.items(), key=lambda kv: -uniq(kv[1])):
        if not r["ours_running"]:
            continue
        lines.append(f"## {c}: {uniq(r)} of our videos live ({len(r['ours_running'])} ad entries; {r['live_ads']} live entries on '{r['page']}', {r['finals']} finals delivered)")
        seen = {}
        for h in r["ours_running"]:
            seen.setdefault(h["match"]["final"], []).append(h)
        for fin, hs in sorted(seen.items(), key=lambda kv: -max(x["days_live"] or 0 for x in kv[1])):
            weak = " (weak match)" if any(x["match"].get("frames", 99) < 6 for x in hs) else ""
            lines.append(f"- {fin.split('/')[-1]} · {max(x['days_live'] or 0 for x in hs)}d live · {len(hs)} ad entries{weak} · {hs[0]['library_url']}")
        lines.append("")
    (OUT / "report.md").write_text("\n".join(lines))


if __name__ == "__main__":
    {"pages": pages, "pull": pull, "match": match}[sys.argv[1]]()
