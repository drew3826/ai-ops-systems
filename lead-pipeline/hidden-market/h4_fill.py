"""Step 4: fill gaps. For targets with no hiring manager or a bad email, search people by a free-text query, then re-run email find + verify.
Reads/writes targets_final.json."""
import json, subprocess, os, re
from concurrent.futures import ThreadPoolExecutor
T = os.environ.get("TREG_BIN", "treg")   # path to the treg CLI
def call(ep, body, cap="0.05"):
    r = subprocess.run([T,"--json","call",ep,"--method","POST","--header",f"X-Treg-Route-Max-Cost: {cap}","--data",json.dumps(body)],capture_output=True,text=True)
    try: d = json.loads(r.stdout); return d.get("result") or {}, (d.get("_treg") or {}).get("charged_micro") or 0
    except Exception: return {}, 0
rows = json.load(open("targets_final.json"))
# overrides.json "search_queries": {company: "founder of <company> ..."} for targets where step 3 found no hiring manager
_ov = json.load(open(os.environ.get("OVERRIDES", "overrides.json"))) if os.path.exists(os.environ.get("OVERRIDES", "overrides.json")) else {}
Q = _ov.get("search_queries", {})
def fill(r):
    cost = 0
    if r["company"] in Q and (not r.get("email") or r.get("email_status") == "invalid"):
        pr, c = call("treg.people.search", {"q": Q[r["company"]], "country": "US", "limit": 5}, "0.01"); cost += c
        ps = (pr.get("output") or {}).get("people") or []
        p = next((p for p in ps if re.search(r"founder|ceo|chief|president|director|coo", (p.get("title") or p.get("headline") or "").lower())), None)
        if p:
            r["hm_name"] = p.get("full_name") or f"{p.get('first_name','')} {p.get('last_name','')}".strip()
            r["hm_title"] = p.get("title") or p.get("headline"); r["hm_linkedin"] = p.get("linkedin_url") or p.get("employee_linkedin")
            if not r.get("domain"): r["domain"] = p.get("company_domain")
        r["email"] = None; r["email_status"] = None
    if r.get("hm_name") and r.get("domain") and not r.get("email"):
        body = {"domain": r["domain"], "full_name": r["hm_name"]}
        if r.get("hm_linkedin"): body["linkedin_url"] = r["hm_linkedin"]
        er, c = call("treg.people.email.find", body); cost += c
        em = (er.get("output") or {}).get("email"); r["email"] = em
        if em:
            vr, c = call("treg.people.email.verify", {"email": em}, "0.01"); cost += c
            vo = vr.get("output") or {}; r["email_status"] = vo.get("status") or ("valid" if vo.get("valid") else "invalid" if vo.get("valid") is False else None)
    return r, cost
with ThreadPoolExecutor(5) as ex: res = list(ex.map(fill, rows))
out = [r for r, _ in res]; json.dump(out, open("targets_final.json", "w"), indent=1)
print("spent $%.4f" % (sum(c for _, c in res)/1e6))
for r in out: print(r["company"][:28], "|", r.get("hm_name"), "|", (r.get("hm_title") or "")[:45], "|", r.get("domain"), "|", r.get("email"), r.get("email_status"))
