#!/usr/bin/env python3
"""Build the Client Briefs hub page (MP/hub/index.html) listing every client sub-page.

A link like <hub url>#<slug> opens that client's page directly (the hub redirects on load).
usage: build_hub.py
"""
import json, pathlib, html

MP = pathlib.Path(__file__).resolve().parent
E = html.escape
rows = []
for syn in sorted(MP.glob("*/synthesis.json")):
    c = syn.parent
    if not (c / "reel" / "index.html").exists():
        continue
    s = json.loads(syn.read_text())
    n = len(json.loads((c / "breakdowns.json").read_text()))
    stage = "Visual brief" if s.get("slots") else "Market proof"
    rows.append((s["snapshot"], c.name, s["client"], s["offer"], n, stage, len(s.get("slots", []))))
rows.sort(reverse=True)
cards = "".join(f'''<a class="card" href="{slug}/index.html" id="{slug}">
  <span class="date">{snap}</span><h2>{E(name)}</h2><p>{E(offer)}</p>
  <span class="meta">{stage}{f" · {k} ad slots" if k else ""} · {n} reference ads</span></a>''' for snap, slug, name, offer, n, stage, k in rows)
page = (MP / "hub_template.html").read_text().replace("{{CARDS}}", cards).replace("{{N}}", str(len(rows)))
(MP / "hub").mkdir(exist_ok=True)
(MP / "hub" / "index.html").write_text(page)
print(len(rows), "clients in hub")
