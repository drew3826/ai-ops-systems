"""Step 1: pull raw signals (LinkedIn hiring posts, Google Jobs, LinkedIn Jobs, DR companies hiring closers).
Edit POSTS / GJ / DR below for your own search. Writes posts.json, google_jobs.json, linkedin_jobs.json to the cwd."""
import json, subprocess, os
from concurrent.futures import ThreadPoolExecutor
T = os.environ.get("TREG_BIN", "treg")   # path to the treg CLI
def call(ep, body=None, query=None):
    a = [T, "--json", "call", ep]
    if body is not None: a += ["--method", "POST", "--data", json.dumps(body)]
    for q in (query or []): a += ["--query", q]
    r = subprocess.run(a, capture_output=True, text=True)
    try: d = json.loads(r.stdout)
    except Exception: return {"_err": r.stdout[:300]}, 0
    return d.get("result") or {}, (d.get("_treg") or {}).get("charged_micro") or 0
POSTS = ["hiring a chief of staff", "looking for a chief of staff", "looking for an integrator", "hiring an integrator", "looking for a COO",
         "hiring a director of operations", "looking for an operator", "right hand to the CEO hiring", "hiring head of growth", "hiring marketing operations",
         "hiring AI operations", "need someone to run operations", "hiring VP of operations"]
GJ = ["chief of staff", "integrator COO", "director of operations", "VP of operations", "head of growth operations", "director of marketing operations",
      "AI operations lead", "head of operations startup", "chief operating officer", "growth marketing director"]
DR = ["high ticket closer", "appointment setter", "remote sales closer"]
def posts(q):
    out, cost, cur = [], 0, None
    for _ in range(2):
        b = {"query": q, "datePosted": "last-month"}
        if cur: b["cursor"] = cur
        r, c = call("anyapi.linkedin.search.posts", b); cost += c
        o = r.get("output") or {}; data = o.get("data") or o
        items = data.get("items") or data.get("posts") or []
        out += [{**p, "_q": q} for p in items]; cur = data.get("nextCursor") or data.get("cursor")
        if not cur: break
    return out, cost
def gjobs(q):
    out, cost, tok = [], 0, None
    for _ in range(2):
        qs = ["engine=google_jobs", f"q={q}", "gl=us", "hl=en", "ltype=1"]
        if tok: qs.append(f"next_page_token={tok}")
        r, c = call("serpapi.x.google-jobs", query=qs); cost += c
        out += [{**j, "_q": q} for j in r.get("jobs_results") or []]
        tok = (r.get("serpapi_pagination") or {}).get("next_page_token")
        if not tok: break
    return out, cost
def lijobs(q, pages=3):
    out, cost, cur = [], 0, None
    for _ in range(pages):
        b = {"query": q, "geoId": "103644278", "postedLimit": "month"}
        if cur: b["cursor"] = cur
        r, c = call("anyapi.linkedin.search.jobs", b); cost += c
        data = (r.get("output") or {}).get("data") or {}
        out += [{**j, "_q": q} for j in data.get("items") or []]; cur = data.get("nextCursor")
        if not cur: break
    return out, cost
with ThreadPoolExecutor(6) as ex:
    P = list(ex.map(posts, POSTS)); G = list(ex.map(gjobs, GJ)); L = list(ex.map(lijobs, GJ + DR))
spent = sum(c for _, c in P + G + L)
json.dump([x for o, _ in P for x in o], open("posts.json", "w"), indent=1)
json.dump([x for o, _ in G for x in o], open("google_jobs.json", "w"), indent=1)
json.dump([x for o, _ in L for x in o], open("linkedin_jobs.json", "w"), indent=1)
print("posts", sum(len(o) for o, _ in P), "| google jobs", sum(len(o) for o, _ in G), "| linkedin jobs", sum(len(o) for o, _ in L), "| spent $%.4f" % (spent/1e6))
