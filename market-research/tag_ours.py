#!/usr/bin/env python3
"""Put our live ads (from ours/matches.json) into the Winning Ads Library, tagged "Made by Meridian Growth Studio".

One row per unique final per client (the longest-running ad entry represents it). If the library already has a row
for that ad (e.g. the research picked it up as the client's own ad), the tag is added to that row instead.
Skips weak matches (fewer than 6 matching frames). Re-running updates days live; it never duplicates rows.
"""
import json, re, sys, pathlib, difflib, datetime

MP = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(MP))
import at

TAG = "Made by Meridian Growth Studio"
norm = lambda s: re.sub(r"[^a-z0-9]", "", (s or "").lower())

matches = json.loads((MP / "ours" / "matches.json").read_text())
clients = {r["id"]: r["fields"].get("Client Name", "") for r in at.listr("clients", "", ["Client Name"])}
lib = at.listr("refs", "", ["Ad Ref", "Tags", "Ad Library Link"])
by_adid = {}
for r in lib:
    m = re.search(r"(\d{10,})$", r["fields"].get("Ad Ref", ""))
    if m:
        by_adid.setdefault(m.group(1), []).append(r)
snap = datetime.date.today().isoformat()
added = tagged = 0
for client, res in matches.items():
    groups = {}
    for h in res["ours_running"]:
        if h["match"].get("frames", 99) < 6:
            continue
        groups.setdefault(h["match"]["final"], []).append(h)
    if not groups:
        continue
    crec = max(clients, key=lambda k: difflib.SequenceMatcher(None, norm(client), norm(clients[k])).ratio())
    if difflib.SequenceMatcher(None, norm(client), norm(clients[crec])).ratio() < 0.6:
        crec = None
    for final, hs in groups.items():
        h = max(hs, key=lambda x: x["days_live"] or 0)
        fname = final.split("/")[-1]
        existing = by_adid.get(str(h["ad_id"]), [])
        if existing:
            for r in existing:
                tags = sorted(set((r["fields"].get("Tags") or []) + [TAG]))
                at.update("refs", r["id"], {"Tags": tags, "Days Live": h["days_live"], "Last Seen": snap})
                tagged += 1
            continue
        slug = re.sub(r"[^a-z0-9]+", "-", client.lower()).strip("-")[:24]
        fields = {"Ad Ref": f"sc-{slug}_{h['days_live']}d_{h['ad_id']}", "Advertiser": res["page"].split(" + ")[0],
                  "Platform": "Meta", "Market Relation": "Client's own", "Days Live": h["days_live"],
                  "Start Date": h["start"], "Still Active": True, "Ad Library Link": h["library_url"], "Last Seen": snap,
                  "Tags": [TAG], "Headline": h.get("title") or "", "Ad Copy": h.get("body") or "",
                  "Breakdown": f"Our final: {final} ({len(hs)} live ad entries use this video)",
                  **({"Clients": [crec]} if crec else {})}
        at.req("POST", at.TABLES["refs"], {"records": [{"fields": {k: v for k, v in fields.items() if v not in (None, "")}}], "typecast": True})
        added += 1
print(f"{added} of our live ads added to the library, {tagged} existing rows tagged")
