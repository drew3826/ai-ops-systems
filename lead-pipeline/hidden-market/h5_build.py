"""Step 5: join the enriched targets with the hand-written ranking (plan.json) and write the ranked CSV + final_rows.json.

    python3 h5_build.py [targets_final.json] [plan.json] [--out ranked.csv]
"""
import json, csv, sys
args = [a for a in sys.argv[1:] if not a.startswith("--")]
OUT = sys.argv[sys.argv.index("--out") + 1] if "--out" in sys.argv else "../hidden-market-targets.csv"
if "--out" in sys.argv: args.remove(OUT)
TARGETS_FILE = args[0] if args else "targets_final.json"
PLAN_FILE = args[1] if len(args) > 1 else "plan.json"
rows = {r["company"].split(" (")[0]: r for r in json.load(open(TARGETS_FILE))}
# plan.json: the ranking, written by hand after reading the targets. Order = rank.
#   [{"company": key, "tier": "A".."D", "why": "why it fits", "how": "how to approach"}, ...]
PLAN = [(x["company"], x["tier"], x["why"], x["how"]) for x in json.load(open(PLAN_FILE))]
out = []
for i, (k, tier, why, how) in enumerate(PLAN, 1):
    r = rows[k]
    posted = "Not posted (signal only)" if r["role"].startswith("(unposted)") else ("Also on LinkedIn" if r["on_linkedin"] else "Not found on LinkedIn")
    em = r.get("email") if r.get("email_status") not in (None, "invalid") else ""
    out.append({"Rank": i, "Tier": tier, "Company": r["company"], "Role": r["role"], "Type": {"cos": "Chief of Staff / Ops leader", "growth": "Growth / Marketing Ops", "dr": "DR ops leader (unposted)"}[r["type"]],
                "LinkedIn status": posted, "Signal source": r["source"], "Hiring manager": r.get("hm_name") or "", "HM title": r.get("hm_title") or "",
                "Email": em, "Email status": r.get("email_status") if em else "", "HM LinkedIn": r.get("hm_linkedin") or "", "Source link": r.get("source_link") or "",
                "Why it fits": why, "How to approach": how})
with open(OUT, "w", newline="") as f:
    w = csv.DictWriter(f, fieldnames=list(out[0].keys())); w.writeheader(); w.writerows(out)
json.dump(out, open(OUT.rsplit(".", 1)[0] + ".json", "w"), indent=1)
for o in out: print(f'{o["Rank"]:>2} [{o["Tier"]}] {o["Company"]:<22} {o["Role"][:44]:<44} {o["LinkedIn status"]:<24} {o["Hiring manager"] or "-"}')
print(len(out), "rows;", sum(1 for o in out if o["Email"]), "with emails;", sum(1 for o in out if o["LinkedIn status"] != "Also on LinkedIn"), "not on LinkedIn")
