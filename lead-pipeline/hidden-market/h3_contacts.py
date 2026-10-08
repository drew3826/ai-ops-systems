"""Step 3: LinkedIn cross-check (is the role already posted?), find the hiring manager by title rank, find + verify an email.
Reads targets.json (+ optional overrides.json); writes targets_final.json."""
import json, subprocess, os, re
from concurrent.futures import ThreadPoolExecutor
T = os.environ.get("TREG_BIN", "treg")   # path to the treg CLI
def call(ep, body, cap="0.05"):
    r = subprocess.run([T,"--json","call",ep,"--method","POST","--header",f"X-Treg-Route-Max-Cost: {cap}","--data",json.dumps(body)],capture_output=True,text=True)
    try: d = json.loads(r.stdout); return d.get("result") or {}, (d.get("_treg") or {}).get("charged_micro") or 0
    except Exception: return {}, 0
t = json.load(open("targets.json"))
# overrides.json (optional): {"fix_by_author": {name: [company, domain]}, "domain_by_company": {company: domain|null},
#                             "name_by_company": {company: display name}, "drop": [author or company names]}
_ov = json.load(open(os.environ.get("OVERRIDES", "overrides.json"))) if os.path.exists(os.environ.get("OVERRIDES", "overrides.json")) else {}
FIX = {k: tuple(v) for k, v in _ov.get("fix_by_author", {}).items()}
CO = _ov.get("domain_by_company", {})
NAME = _ov.get("name_by_company", {})
DROP = set(_ov.get("drop", []))
rows = []
for r in t:
    if r.get("hm_name") in DROP or r["company"] in DROP: continue
    if r.get("hm_name") in FIX: r["company"], r["domain"] = FIX[r["hm_name"]]
    if r["company"] in CO: r["domain"] = CO[r["company"]]
    r["company"] = NAME.get(r["company"], r["company"])
    rows.append(r)
HM = {"cos": [r"founder|\bceo\b", r"\bcoo\b|chief operating", r"president"], "dr": [r"\bcoo\b|chief operating", r"founder|\bceo\b", r"president|director of operations|vp.*operations"],
      "growth": [r"\bcmo\b|chief marketing|vp.*(marketing|growth)", r"founder|\bceo\b", r"head of (marketing|growth)"]}
BAD = r"assistant|intern|engineer|developer|sales rep|recruit|account|finance|cto|technology"
def rank(typ, title):
    t_ = (title or "").lower()
    if not t_ or re.search(BAD, t_): return 99
    for i, p in enumerate(HM[typ]):
        if re.search(p, t_): return i
    return 99
spent = [0]
def work(r):
    cost = 0
    # LinkedIn cross-check: is this role posted on LinkedIn?
    short = re.sub(r"\(.*?\)", "", r["role"]).strip()
    q = f"{short} {r['company'].split('(')[0].strip()}"
    li, c = call("anyapi.linkedin.search.jobs", {"query": q[:90], "geoId": "103644278"}, "0.01"); cost += c
    items = ((li.get("output") or {}).get("data") or {}).get("items") or []
    key = r["company"].split()[0].lower()
    r["on_linkedin"] = any(key in (i.get("company") or "").lower() for i in items) if not r["role"].startswith("(unposted)") else False
    if not r.get("hm_name") and r.get("domain"):
        pr, c = call("treg.people.search", {"company_domain": r["domain"], "country": "US", "limit": 50}, "0.005"); cost += c
        ps = (pr.get("output") or {}).get("people") or []
        ps = [p for p in ps if (p.get("first_name") or p.get("full_name"))]
        ps.sort(key=lambda p: rank(r["type"], p.get("title")))
        if ps and rank(r["type"], ps[0].get("title")) < 99:
            p = ps[0]; r["hm_name"] = p.get("full_name") or f"{p.get('first_name','')} {p.get('last_name','')}".strip()
            r["hm_title"] = p.get("title"); r["hm_linkedin"] = p.get("employee_linkedin") or p.get("linkedin_url"); r["employees"] = r.get("employees") or p.get("employee_count")
    if r.get("hm_name") and r.get("domain"):
        body = {"domain": r["domain"], "full_name": r["hm_name"]}
        if r.get("hm_linkedin"): body["linkedin_url"] = r["hm_linkedin"].replace("uk.linkedin", "www.linkedin")
        er, c = call("treg.people.email.find", body); cost += c
        em = (er.get("output") or {}).get("email"); r["email"] = em
        if em:
            vr, c = call("treg.people.email.verify", {"email": em}, "0.01"); cost += c
            vo = vr.get("output") or {}; r["email_status"] = vo.get("status") or ("valid" if vo.get("valid") else "invalid" if vo.get("valid") is False else None)
    r.pop("_enrich", None); return r, cost
with ThreadPoolExecutor(5) as ex: res = list(ex.map(work, rows))
out = [r for r, _ in res]; json.dump(out, open("targets_final.json", "w"), indent=1)
print("spent $%.4f" % (sum(c for _, c in res)/1e6))
for r in out: print(r["type"], "|", r["company"][:30], "|", r["role"][:40], "| LI:", r["on_linkedin"], "|", r.get("hm_name"), "|", (r.get("hm_title") or "")[:35], "|", r.get("email"), r.get("email_status"))
