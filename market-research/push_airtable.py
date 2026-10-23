#!/usr/bin/env python3
"""Write one client's analysed reference ads into the Reference Ads table, linked to its Research Brief.

usage: push_airtable.py <client_dir> <research_brief_rec or -> <client_rec> <reel_url or ->
Token: AIRTABLE_TOKEN environment variable (never printed).
Thumbnails are attached from the published reel (t/<ref>.jpg) when the reel URL serves them publicly; otherwise skipped.
"""
import json, sys, pathlib, urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import at  # noqa: E402
try:
    sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "private-pages"))
    from rp import web_link  # hub artifact link -> the client's private web page (same #ref); not shipped
except ImportError:
    web_link = lambda url: url

BASE, TABLE, TOKEN = at.BASE, at.TABLES["refs"], at.TOKEN


def post(records):
    req = urllib.request.Request(f"https://api.airtable.com/v0/{BASE}/{TABLE}", method="POST",
                                 data=json.dumps({"records": records, "typecast": True}).encode(),
                                 headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(req).read())


def columns(m, b):
    """Split-out columns: body copy, headline, landing page and the main breakdown parts."""
    f = {"Ad Copy": m.get("body") or "", "Headline": m.get("title") or "", "Pacing": b.get("pacing", ""),
         "Captions": b.get("captions", ""), "Graphics": b.get("graphics", ""), "Production": b.get("production", ""),
         "Offer": b.get("offer_mechanism", ""), "Proof": b.get("proof_used", ""), "Why It Works": b.get("why_it_works", "")}
    if (m.get("link_url") or "").startswith("http"):
        f["Landing Page"] = m["link_url"]
    return {k: v for k, v in f.items() if v}


def main():
    c, brief, client, reel = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3], sys.argv[4]
    media = {r["ref"]: r for r in json.loads((c / "media.json").read_text())}
    rows = []
    for b in json.loads((c / "breakdowns.json").read_text()):
        m = media[b["ref"]]
        rows.append({"fields": {
            "Ad Ref": b["ref"], "Advertiser": m["page_name"], "Platform": "Meta",
            "Market Relation": m["relation"], "Days Live": m["days_live"], "Start Date": m["start"],
            "Still Active": True, "Ad Library Link": m["library_url"], **({"Drive File": web_link(f"{reel}#{b['ref']}")} if reel != "-" else {}),
            "Length (s)": m.get("length_s"), "Format": b["format"], "Hook Type": b["hook_type"],
            "Hook": f"Spoken: {b['hook_spoken']}\nOn screen: {b['hook_onscreen_text']}\nVisual: {b['hook_visual']}",
            "Structure": "\n".join(b["structure"]),
            "Breakdown": "\n".join(f"{k}: {b[k]}" for k in ["format_detail", "production", "pacing", "captions", "graphics",
                                                           "offer_mechanism", "proof_used", "cta", "why_it_works"]) + f"\nborrow: {b.get('reusable_for_client')}\nrelevance: {b['relevance']}/5",
            "Transcript": m.get("transcript") or "",
            **columns(m, b),
            "Clients": [client], **({"Research Briefs": [brief]} if brief != "-" else {})}})
    # upsert: a ref already in the library for this client is updated, not duplicated
    existing = {}
    for r in at.listr("refs", "", ["Ad Ref", "Clients"]):
        if client in (r["fields"].get("Clients") or []):
            existing[r["fields"].get("Ad Ref")] = r["id"]
    new, upd = [], 0
    for row in rows:
        rid = existing.get(row["fields"]["Ad Ref"])
        if rid:
            f = dict(row["fields"]); f.pop("Clients", None)
            at.update("refs", rid, f); upd += 1
        else:
            new.append(row)
    n = 0
    for i in range(0, len(new), 10):
        n += len(post(new[i:i + 10])["records"])
    print(n, "new reference ads written,", upd, "updated")


if __name__ == "__main__":
    main()
