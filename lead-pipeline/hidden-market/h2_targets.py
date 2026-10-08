"""Step 2: resolve each hand-picked target to a company + domain (and enrich post authors). Reads posts.json,
google_jobs.json and targets_input.json; writes targets.json. Each call carries an X-Treg-Route-Max-Cost cap."""
import json, subprocess, os, re
from concurrent.futures import ThreadPoolExecutor
T = os.environ.get("TREG_BIN", "treg")   # path to the treg CLI
def call(ep, body, cap="0.02"):
    r = subprocess.run([T,"--json","call",ep,"--method","POST","--header",f"X-Treg-Route-Max-Cost: {cap}","--data",json.dumps(body)],capture_output=True,text=True)
    try: d = json.loads(r.stdout); return d.get("result") or {}, (d.get("_treg") or {}).get("charged_micro") or 0
    except Exception: return {}, 0
posts = {x["authorName"]: x for x in json.load(open("posts.json"))}
gj = {(j["company_name"]): j for j in json.load(open("google_jobs.json"))}
# Targets you picked by hand from the raw hits. type: cos = Chief of Staff/Integrator/Ops leader, growth = Growth/Marketing Ops, dr = DR ops leader
# targets_input.json: {"post_targets": [{"author", "role", "type", "company"|null}],
#                      "company_targets": [{"company", "role", "type", "source": "post"|"gjobs"|"dr"}]}
_inp = json.load(open(os.environ.get("TARGETS_INPUT", "targets_input.json")))
T_POST = [(t["author"], t["role"], t["type"], t.get("company")) for t in _inp["post_targets"]]
T_CO = [(t["company"], t["role"], t["type"], t["source"]) for t in _inp["company_targets"]]
spent = [0]
def enrich_author(t):
    name, role, typ, co = t; x = posts[name]
    r, c = call("treg.people.enrich", {"linkedin_url": x["authorUrl"].replace("uk.linkedin","www.linkedin"), "full_name": name}); spent[0] += c
    o = r.get("output") or {}
    comp = o.get("company") or {}
    cname = co or (comp.get("name") if isinstance(comp, dict) else comp) or o.get("company_name") or o.get("organization")
    dom = (comp.get("domain") if isinstance(comp, dict) else None) or o.get("company_domain") or o.get("domain")
    return {"company": cname, "domain": dom, "role": role, "type": typ, "source": "LinkedIn post by hiring manager", "source_link": x["url"],
            "hm_name": name, "hm_title": o.get("title") or o.get("job_title") or o.get("headline"), "hm_linkedin": x["authorUrl"], "_enrich": o}
def resolve(t):
    co, role, typ, src = t
    r, c = call("treg.companies.search", {"name": co, "country": "US", "limit": 3}, "0.01"); spent[0] += c
    cs = (r.get("output") or {}).get("companies") or []; cc = cs[0] if cs else {}
    j = gj.get(co) or next((v for k, v in gj.items() if co.lower().split()[0] in (k or "").lower()), {})
    link = (j.get("share_link") or "") if src == "gjobs" else ""
    if src == "post": link = next((p["url"] for p in posts.values() if co.split()[0].lower() in (p.get("text") or "").lower()[:300]), "")
    return {"company": cc.get("name") or co, "domain": cc.get("domain"), "employees": cc.get("employees"), "role": role, "type": typ,
            "source": {"gjobs": "Off-LinkedIn posting (Google Jobs via " + (j.get("via") or "?") + ")", "post": "LinkedIn post", "dr": "DR scaling signal: hiring closers/setters, no ops role posted"}[src],
            "source_link": link}
with ThreadPoolExecutor(6) as ex: rows = list(ex.map(enrich_author, T_POST)) + list(ex.map(resolve, T_CO))
json.dump(rows, open("targets.json","w"), indent=1)
print("spent $%.4f" % (spent[0]/1e6))
for r in rows: print(r["type"], "|", r["company"], "|", r["domain"], "|", r.get("hm_name"), "|", (r.get("hm_title") or "")[:50], "|", r.get("employees"))
