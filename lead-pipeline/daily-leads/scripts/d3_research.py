"""Step 3: for each picked candidate (runs/<date>/candidates.json, written by Claude), find the person,
contact routes and public footprint. Writes research/<slug>.json + a compact research/<slug>.md to read.

candidates.json: [{"id", "company", "role", "lead_kind", "source_url",
                   "domain"?, "person"?, "person_linkedin"?, "hm_hint"? (regex of titles to look for, default founder|ceo),
                   "x"?, "ig"?, "fb_page"?}]"""
import json, os, re, sys, difflib, datetime
from concurrent.futures import ThreadPoolExecutor
from lib import call, out, RUN, slug, spent

RES = os.path.join(RUN, "research"); os.makedirs(RES, exist_ok=True)
TODAY = datetime.date.fromisoformat(os.path.basename(RUN))

def serp(q, n=10):
    r = call("treg.google.serp.organic", {"q": q, "limit": n}, cap="0.01")
    return [{k: x.get(k) for k in ("title", "url", "snippet", "date")} for x in (out(r).get("results") or [])] if isinstance(out(r), dict) else []

def find_person(c):
    if c.get("person"): return
    hint = c.get("hm_hint") or r"founder|\bceo\b|owner|president"
    if c.get("domain"):
        r = call("treg.people.search", {"company_domain": c["domain"], "limit": 25}, cap="0.01")
        ps = (out(r).get("people") or []) if isinstance(out(r), dict) else []
        ps = [p for p in ps if re.search(hint, (p.get("title") or "").lower())]
        if ps:
            p = ps[0]; c["person"] = p.get("full_name") or f'{p.get("first_name","")} {p.get("last_name","")}'.strip()
            c["person_title"] = p.get("title"); c["person_linkedin"] = p.get("linkedin_url") or p.get("employee_linkedin"); return
    # fall back to a Google search for the LinkedIn profile
    for x in serp(f'site:linkedin.com/in "{c["company"]}" founder OR CEO', 5):
        if "/in/" in (x["url"] or ""):
            c["person"] = (x["title"] or "").split(" - ")[0].split(" – ")[0].strip()
            c["person_linkedin"] = x["url"]; c["person_title"] = x["title"]; return

def enrich(c):
    if not c.get("person_linkedin"): return
    r = call("treg.people.enrich", {"linkedin_url": c["person_linkedin"], "full_name": c.get("person")}, cap="0.02")
    o = out(r) if isinstance(out(r), dict) else {}
    raw = (r.get("raw") or {}).get("person") or {}
    c["person_title"] = c.get("person_title") or o.get("title") or raw.get("headline")
    c["about"] = (raw.get("about_me") or "")[:800]
    c["domain"] = c.get("domain") or o.get("company_domain")
    em = re.search(r"[\w.+-]+@[\w-]+\.[\w.]+", c["about"] or "")
    if em: c["email"], c["email_status"] = em.group(0), "public on profile"
    for k in ("twitter_url", "twitter", "x_url"):
        v = raw.get(k) or o.get(k)
        if v and not c.get("x"): c["x"] = v.rstrip("/").split("/")[-1]

def email(c):
    if c.get("email") or not (c.get("person") and c.get("domain")): return
    body = {"domain": c["domain"], "full_name": c["person"]}
    if c.get("person_linkedin"): body["linkedin_url"] = c["person_linkedin"]
    em = (out(call("treg.people.email.find", body)) or {}).get("email")
    if em:
        v = out(call("treg.people.email.verify", {"email": em}, cap="0.01")) or {}
        c["email"] = em; c["email_status"] = v.get("status") or ("valid" if v.get("valid") else "unverified")

def socials(c):
    name = c.get("person") or ""
    if name and not c.get("x"):
        for x in serp(f'"{name}" "{c["company"]}" site:x.com OR site:twitter.com', 5):
            m = re.search(r"(?:x|twitter)\.com/([A-Za-z0-9_]{2,15})(?:[/?]|$)", x["url"] or "")
            if m and m.group(1).lower() not in ("search", "home", "i", "hashtag", "intent"): c["x"] = m.group(1); c["x_source"] = x["url"]; break
    if name and not c.get("ig"):
        for x in serp(f'"{name}" site:instagram.com', 5):
            m = re.search(r"instagram\.com/([A-Za-z0-9_.]{2,30})/?(?:$|\?)", x["url"] or "")
            if m and m.group(1) not in ("p", "reel", "explore"): c["ig"] = m.group(1); c["ig_source"] = x["url"]; break

def li_posts(c):
    if not c.get("person_linkedin"): return []
    r = call("treg.linkedin.user.posts", {"linkedin_url": c["person_linkedin"].split("?")[0], "limit": 30}, cap="0.02")
    o = out(r); ps = (o.get("posts") or o.get("items") or []) if isinstance(o, dict) else []
    return [{"date": (p.get("date") or p.get("postedAt") or "")[:10], "text": (p.get("content") or p.get("text") or "")[:900],
             "reactions": p.get("reactionCount"), "comments": p.get("commentCount"),
             "url": p.get("url") or (f'https://www.linkedin.com/feed/update/{p["id"]}' if p.get("id") else "")} for p in ps]

def x_posts(c):
    if not c.get("x"): return []
    r = call("anyapi.x.user.posts", {"handle": c["x"], "limit": 40}, cap="0.01")
    o = out(r); ts = (o.get("tweets") or o.get("items") or []) if isinstance(o, dict) else []
    return [{"date": (t.get("createdAt") or t.get("created_at") or "")[:16], "text": (t.get("text") or t.get("fullText") or "")[:500],
             "url": t.get("url") or ""} for t in ts]

def ig_profile(c):
    if not c.get("ig"): return {}
    o = out(call("treg.instagram.user.profile", {"username": c["ig"]}, cap="0.01"))
    return {k: o.get(k) for k in ("username", "full_name", "followers", "posts_count", "biography")} if isinstance(o, dict) else {}

def footprint_search(c):
    """Podcasts, interviews, talks, articles, Reddit/community questions: the 'they actually care' evidence."""
    name, co = c.get("person") or "", c["company"]
    qs = [f'"{name}" podcast', f'"{name}" interview OR episode OR keynote', f'"{name}" "{co}"',
          f'"{co}" news', f'"{co}" site:reddit.com']
    if not name: qs = qs[3:]
    res = {}
    for q in qs: res[q] = serp(q, 8)
    sp = call("scrapecreators.x.v1-spotify-search", query=[f"query={name or co}"], cap="0.01")
    eps = []
    for key in ("episodes", "episodesV2", "podcastEpisodes"):
        for e in (sp.get(key) or {}).get("items", []) if isinstance(sp.get(key), dict) else (sp.get(key) or []):
            d = e.get("data") or e.get("item", {}).get("data") or e
            if d.get("name"): eps.append({"name": d.get("name"), "show": ((d.get("podcastV2") or {}).get("data") or {}).get("name"),
                                         "date": ((d.get("releaseDate") or {}).get("isoString") or "")[:10], "uri": d.get("uri")})
    res["spotify episodes"] = eps[:10]
    return res

def meta_ads(c):
    """Is the company running Meta ads right now (paid-ads lane)? Count + a few live ads with days live."""
    r = call("scrapecreators.x.v1-facebook-adlibrary-search-companies", query=[f"query={c['company']}"], cap="0.01")
    cands = r.get("searchResults") or []
    def sc(p): return difflib.SequenceMatcher(None, re.sub(r"\W", "", c["company"].lower()), re.sub(r"\W", "", (p.get("name") or "").lower())).ratio()
    cands = sorted(cands, key=lambda p: -sc(p))
    if c.get("fb_page"): page = {"page_id": c["fb_page"], "name": c["company"]}
    elif cands and sc(cands[0]) >= 0.85: page = cands[0]
    else: return {"page": None, "note": "no confident Facebook page match", "candidates": [p.get("name") for p in cands[:4]]}
    a = call("scrapecreators.x.v1-facebook-adlibrary-company-ads", query=[f"pageId={page['page_id']}", "status=ACTIVE", "country=ALL"], cap="0.01")
    ads = []
    for x in a.get("results") or []:
        s = x.get("snapshot") or {}; body = s.get("body"); body = body.get("text") if isinstance(body, dict) else body
        start = datetime.date.fromtimestamp(x["start_date"]) if x.get("start_date") else None
        ads.append({"days_live": (TODAY - start).days if start else None, "body": (body or "")[:200],
                    "video": bool(s.get("videos")), "url": f'https://www.facebook.com/ads/library/?id={x.get("ad_archive_id")}'})
    ads.sort(key=lambda z: -(z["days_live"] or 0))
    return {"page": page.get("name"), "page_id": page["page_id"], "active_ads_first_page": len(ads), "ads": ads[:8]}

def research(c):
    done = os.path.join(RES, f'.{c["id"]}.done')
    if os.path.exists(done): return open(done).read()
    try: s = _research(c)
    except Exception as e: return f'FAILED {c["company"]}: {e}'
    open(done, "w").write(s); return s

def _research(c):
    find_person(c); enrich(c); email(c); socials(c)
    with ThreadPoolExecutor(5) as ex:
        f = {k: ex.submit(fn, c) for k, fn in (("linkedin_posts", li_posts), ("x_posts", x_posts), ("instagram", ig_profile),
                                                ("search", footprint_search), ("meta_ads", meta_ads))}
        c.update({k: v.result() for k, v in f.items()})
    s = slug(f'{c.get("person") or ""} {c["company"]}')
    json.dump(c, open(os.path.join(RES, s + ".json"), "w"), indent=1)
    with open(os.path.join(RES, s + ".md"), "w") as f:
        f.write(f'# {c.get("person")} — {c.get("person_title")} @ {c["company"]} ({c.get("domain")})\n')
        f.write(f'Role: {c["role"]} | lead: {c["lead_kind"]} | source: {c["source_url"]}\n')
        f.write(f'Email: {c.get("email")} ({c.get("email_status")}) | LinkedIn: {c.get("person_linkedin")} | X: {c.get("x")} {c.get("x_source","")} | IG: {c.get("ig")} {c.get("ig_source","")}\n')
        if c.get("about"): f.write(f'About: {c["about"]}\n')
        f.write("\n## LinkedIn posts (newest first)\n")
        for p in c["linkedin_posts"]: f.write(f'- {p["date"]} [{p["reactions"]}r/{p["comments"]}c] {re.sub(chr(10)+"+", " / ", p["text"])} <{p["url"]}>\n')
        f.write("\n## X posts\n")
        for p in c["x_posts"]: f.write(f'- {p["date"]} {p["text"]} <{p["url"]}>\n')
        f.write(f'\n## Instagram\n{json.dumps(c["instagram"])}\n\n## Web footprint\n')
        for q, rows in c["search"].items():
            f.write(f'### {q}\n')
            for x in rows: f.write(f'- {x.get("date") or x.get("show") or ""} {x.get("title") or x.get("name")} — {x.get("snippet") or ""} <{x.get("url") or x.get("uri")}>\n')
        f.write(f'\n## Meta ads\n{json.dumps(c["meta_ads"], indent=1)}\n')
    return s

if __name__ == "__main__":
    cands = json.load(open(os.path.join(RUN, "candidates.json")))
    if len(sys.argv) > 1: cands = [c for c in cands if c["id"] in sys.argv[1:]]
    with ThreadPoolExecutor(4) as ex:
        for s in ex.map(research, cands): print("done", s)
    print(f"spent today ${spent():.3f}")
