"""Step 1: pull fresh hits (job posts + founder/exec posts) and write hits.jsonl for Jev.
Dedups against every earlier run via ../seen.json. Excludes anything listed in blocklist.txt."""
import json, os, glob
from concurrent.futures import ThreadPoolExecutor
from lib import call, out, RUN, ROOT, spent, load

FIRST = not glob.glob(os.path.join(ROOT, "runs", "*", "hits.jsonl"))
WINDOW = "last-month" if FIRST else "last-week"   # first run looks back further

# Founder / exec posts: hiring signals AND pain signals (the problem before a job exists)
POSTS = [
 # hiring
 "hiring a chief of staff", "looking for an integrator", "hiring head of operations", "looking for a COO",
 "hiring head of growth", "hiring performance marketing lead", "hiring head of paid acquisition",
 "hiring marketing operations", "hiring head of content operations", "hiring creative operations",
 "hiring AI operations", "looking for a fractional COO", "looking for a fractional head of growth",
 "looking for an advisor growth", "need an operator",
 # pain (no job posted yet)
 "our paid ads stopped working", "creative fatigue meta ads", "struggling to scale paid ads",
 "content production bottleneck", "scaling content team agency", "ad creative testing process broken",
 "show rate sales calls dropping", "CAC keeps rising", "need help with AI workflows for our team",
 "ROAS dropped", "meta ads not scaling", "our agency is drowning in work", "founder bottleneck operations",
 "we can't keep up with content", "video editing bottleneck", "ugc creative not converting", "attribution is broken",
 "we're scaling too fast to keep up", "our ops are a mess", "I'm the bottleneck in my business", "struggling to hire a COO",
 "spent too much on ads", "lead quality dropped", "no-show rate sales calls", "content team burnout",
]
# Job boards off and on LinkedIn (remote)
JOBS = [
 "chief of staff", "integrator COO", "head of operations", "VP operations",
 "head of growth", "director of growth marketing", "head of paid acquisition", "director of performance marketing",
 "marketing operations director", "head of content operations", "director of content operations",
 "creative operations director", "AI operations lead", "head of operations agency", "COO media company",
]

def li_posts(q):
    r = call("anyapi.linkedin.search.posts", {"query": q, "datePosted": WINDOW})
    o = out(r); items = (o.get("items") or o.get("posts") or []) if isinstance(o, dict) else []
    return [{"kind": "linkedin_post", "q": q, "title": "", "company": "", "location": "",
             "salary": "", "author": p.get("authorName") or "", "author_url": p.get("authorUrl") or "",
             "author_headline": p.get("authorHeadline") or p.get("authorTitle") or "",
             "text": (p.get("text") or "")[:1200], "url": p.get("url") or "", "date": p.get("postedAt") or p.get("date") or ""}
            for p in items]

def g_jobs(q):
    r = call("serpapi.x.google-jobs", query=["engine=google_jobs", f"q={q}", "gl=us", "hl=en", "ltype=1"])
    res = []
    for j in r.get("jobs_results") or []:
        ext = j.get("detected_extensions") or {}
        link = j.get("share_link") or ((j.get("apply_options") or [{}])[0].get("link")) or ""
        res.append({"kind": "google_job", "q": q, "title": j.get("title") or "", "company": j.get("company_name") or "",
                    "location": j.get("location") or "", "salary": ext.get("salary") or "", "author": "",
                    "text": (j.get("description") or "")[:1200], "url": link, "via": j.get("via") or "",
                    "date": ext.get("posted_at") or ""})
    return res

def li_jobs(q):
    r = call("anyapi.linkedin.search.jobs", {"query": q, "geoId": "103644278", "postedLimit": "week"})
    o = out(r); items = o.get("items") if isinstance(o, dict) else []
    return [{"kind": "linkedin_job", "q": q, "title": j.get("title") or "", "company": j.get("company") or j.get("companyName") or "",
             "location": j.get("location") or "", "salary": j.get("salary") or "", "author": "",
             "text": (j.get("description") or "")[:1200], "url": j.get("url") or j.get("link") or "", "date": j.get("postedAt") or ""}
            for j in items or []]

def clients():
    """Off-limits names (your own clients, current employer, anyone you must not approach): one per line in blocklist.txt."""
    f = os.path.join(ROOT, "blocklist.txt")
    if not os.path.exists(f): return set()
    return {l.strip().lower() for l in open(f) if len(l.strip()) > 3}

if __name__ == "__main__":
    with ThreadPoolExecutor(6) as ex:
        hits = [h for batch in ex.map(li_posts, POSTS) for h in batch]
        hits += [h for batch in ex.map(g_jobs, JOBS) for h in batch]
        hits += [h for batch in ex.map(li_jobs, JOBS) for h in batch]
    seen_p = os.path.join(ROOT, "seen.json"); seen = set(load(seen_p, []))
    block = clients(); fresh = []
    for h in hits:
        key = h["url"] or f'{h["company"]}|{h["title"]}|{h["author"]}'
        blob = f'{h["company"]} {h.get("author_headline","")}'.lower()
        if key in seen or any(c in blob for c in block): continue
        seen.add(key); h["id"] = str(len(fresh)); fresh.append(h)
    json.dump(sorted(seen), open(seen_p, "w"))
    with open(os.path.join(RUN, "hits.jsonl"), "w") as f:
        for h in fresh:
            f.write(json.dumps({"id": h["id"], "state": {k: h.get(k, "") for k in ("kind", "title", "company", "location", "salary", "author", "text")}, "raw": h}) + "\n")
    print(f"{len(hits)} raw, {len(fresh)} new | window {WINDOW} | spent today ${spent():.3f}")
