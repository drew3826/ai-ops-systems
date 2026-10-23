#!/usr/bin/env python3
"""Write section 6b (Market Proof & Formats) as markdown for the copy brief. usage: build_doc.py <client_dir> <reel_url>"""
import json, sys, pathlib
c = pathlib.Path(sys.argv[1]); url = sys.argv[2]
s = json.loads((c / "synthesis.json").read_text())
m = {r["ref"]: r for r in json.loads((c / "media.json").read_text())}
link = lambda r: f"[{m[r]['page_name']}, {m[r]['days_live']}d live]({url}#{r})"
L = [f"# {s['client']}: Copy Brief Section 6b, Market Proof & Formats", "",
     f"Snapshot {s['snapshot']}. Watch every reference ad here: {url}", "", f"*How this was built:* {s['method']}", "",
     "## Key findings", *[f"- {h}" for h in s["headline"]], "",
     "## Format picks (use these when assigning formats to concepts)"]
for p in s["picks"]:
    L += [f"### {p['concept']}", f"- the copywriter's draft format: {p['writer_format']}", f"- **Use: {p['pick']}**",
          f"- Why: {p['reason']}", f"- Watch: " + " · ".join(link(r) for r in p["refs"]), ""]
if any(h.get("hooks") for h in s.get("hooks", [])):
    import hook_formulas
    HF = hook_formulas.load()
    L += ["## Alternative hooks (optional, from the house hook formulas, only where the research shows a fit; the writer chooses and writes the final words)"]
    for h in [h for h in s["hooks"] if h.get("hooks")]:
        f = HF.get(h["id"], {})
        conf = h.get("confirm") or []
        conf = [conf] if isinstance(conf, str) else conf
        L += [f"### {h['id']}. {f.get('name', '')}", f"- Formula: {f.get('formula', '')}",
              *[f"- Alternative: \"{x}\"" for x in h["hooks"]],
              *([f"- Built from: {h['built_from']}"] if h.get("built_from") else []),
              *([f"- Fits: {h['fits']}"] if h.get("fits") else []),
              *([f"- Confirm with client: " + "; ".join(conf)] if conf else []), ""]
L += ["## Winning formats (beat structures; the writer supplies the words)"]
for f in s["formats"]:
    L += [f"### {f['id']}. {f['name']}", f"- Evidence: {f['evidence']}", f"- Why it works: {f['why']}",
          f"- Beat structure: {f['timing']}", f"- Watch: " + " · ".join(link(r) for r in f["refs"]), ""]
L += ["## Saturation flags (avoid or reframe)", *[f"- **{x['flag']}**: used by {x['who']}. {x['advice']}" for x in s["saturation"]], "",
      "## Open space", *[f"- {w}" for w in s["white_space"]], "",
      "## Reference library (longest-running first)"]
b = {x["ref"]: x for x in json.loads((c / "breakdowns.json").read_text())}
for r in sorted(b, key=lambda r: -m[r]["days_live"]):
    L += [f"- {link(r)} · {m[r]['relation']} · {b[r]['format']} · Hook: \"{b[r]['hook_spoken'][:140]}\" · [Ad Library]({m[r]['library_url']})"]
(c / "6b.md").write_text("\n".join(L)); print(len("\n".join(L)))
