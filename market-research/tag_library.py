#!/usr/bin/env python3
"""Tag a client's analysed ads for the Winning Ads Library.

  tag_library.py jev <client_dir>      Jev pass: industry, CTA type, business models -> <client_dir>/library_tags.json
  tag_library.py push <client_dir>     merge library_tags.json + library_text.json (written by the Sonnet pass) and
                                        update the Winning Ads Library rows (matched by Ad Ref)
library_text.json (Sonnet, one object per ref): {ref, angle, angle_type, hook_category, cta, tags[],
  and, only where Jev was unsure: industry / cta_type / business_model}
"""
import json, os, sys, pathlib, datetime

MP = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(MP))
sys.path.insert(0, os.environ.get("JEV_HOME", str(MP.parent / "jev-decisions")))  # the Jev client + task files

MODELS = {"high_ticket": "High-ticket service ($1K+)", "low_ticket_service": "Low-ticket service", "ecom": "Ecom / DTC product",
          "subscription": "Subscription / Membership", "saas_app": "SaaS / App", "info_product": "Info product / Course",
          "local_business": "Local business", "b2b": "B2B", "lead_gen": "Lead gen / booked calls", "marketplace": "Marketplace / Platform"}


def jev(c):
    from jev import run_many
    media = {r["ref"]: r for r in json.loads((c / "media.json").read_text())}
    bd = json.loads((c / "breakdowns.json").read_text())
    reqs = [{"id": b["ref"], "state": {"advertiser": media[b["ref"]]["page_name"], "ad_title": media[b["ref"]].get("title") or "",
             "ad_copy": (media[b["ref"]].get("body") or "")[:600], "landing_url": media[b["ref"]].get("link_url") or "",
             "offer": b.get("offer_mechanism", ""), "cta": b.get("cta", ""), "breakdown_format": b.get("format", "")}} for b in bd]
    res = run_many("ad_library_tag", reqs, 8)
    out = {}
    for b, r in zip(bd, res):
        if "error" in r:
            out[b["ref"]] = {"review": ["industry", "cta_type", "business_model"]}
            continue
        d = r["decisions"]
        o = {"industry": d["industry"]["value"], "cta_type": d["cta_type"]["value"], "review": []}
        for k in ("industry", "cta_type"):
            if d[k]["status"] == "review":
                o["review"].append(k)
        o["business_model"] = [MODELS[k] for k in MODELS if d[k]["status"] == "yes"]
        if any(d[k]["status"] == "review" for k in MODELS) or not o["business_model"]:
            o["review"].append("business_model")
        out[b["ref"]] = o
    (c / "library_tags.json").write_text(json.dumps(out, indent=1))
    n = sum(1 for o in out.values() if o["review"])
    print(f"{len(out)} ads tagged by Jev; {n} have something for the Sonnet pass to confirm")


def push(c):
    import at
    tags = json.loads((c / "library_tags.json").read_text())
    text = {t["ref"]: t for t in json.loads((c / "library_text.json").read_text())}
    bd = {b["ref"]: b for b in json.loads((c / "breakdowns.json").read_text())}
    media = {r["ref"]: r for r in json.loads((c / "media.json").read_text())}
    syn = c / "synthesis.json"  # absent on a Library pass (PASS=L)
    snap = (json.loads(syn.read_text()).get("snapshot") if syn.exists() else None) or datetime.date.today().isoformat()
    n = 0
    for ref, t in text.items():
        j = tags.get(ref, {})
        f = {"Industry": t.get("niche"), "Industry Category": t.get("industry") or j.get("industry"),
             "Business Model": t.get("business_model") or j.get("business_model") or [],
             "CTA Type": t.get("cta_type") or j.get("cta_type"),
             "Angle": t.get("angle", ""), "Angle Type": t.get("angle_type"), "Hook Category": t.get("hook_category"),
             "CTA": t.get("cta", ""), "Format Type": bd.get(ref, {}).get("format"),
             "Tags": t.get("tags", []), "Last Seen": snap,
             "Transcript": media.get(ref, {}).get("transcript") or None}
        f = {k: v for k, v in f.items() if v not in (None, "")}
        for row in at.listr("refs", f"{{Ad Ref}}='{ref}'", ["Ad Ref"]):
            at.update("refs", row["id"], f)
            n += 1
    print(f"{n} library rows updated")


if __name__ == "__main__":
    {"jev": jev, "push": push}[sys.argv[1]](pathlib.Path(sys.argv[2]))
