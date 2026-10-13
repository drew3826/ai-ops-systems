#!/usr/bin/env python3
"""Write ae/jsx/config.jsx for build.jsx: VO placements + word times, archival / HeyGen / creator picks, UI manifest, fonts."""
import json
from pathlib import Path

P = Path(__file__).resolve().parents[1]

def jload(rel, default):
    f = P / rel
    return json.load(open(f)) if f.exists() else default

# ---- VO: placements + word times come from timeline.py (one source of truth) ----
import sys
sys.path.insert(0, str(P / "scripts"))
import timeline as TLm
_, _vo, _ = TLm.layout("hero")
VO = {k: (TLm.VO_TAKE[k], at) for k, at in _vo.items()}
def words(vid, take, t0):
    return [[w[0], round(t0 + w[1], 3), round(t0 + w[2], 3)] for w in TLm.align(vid)]

vo = {k: {"take": t, "at": at, "words": words(k, t, at)} for k, (t, at) in VO.items()}

# narrator captions: phrase-sized chunks (split on punctuation, max ~5 words)
caps = []
for k, v in vo.items():
    chunk = []
    for w in v["words"]:
        chunk.append(w)
        if w[0][-1] in ".,?!" or len(chunk) >= 5:
            caps.append({"text": " ".join(x[0] for x in chunk), "t0": chunk[0][1], "t1": chunk[-1][2] + 0.12}); chunk = []
    if chunk: caps.append({"text": " ".join(x[0] for x in chunk), "t0": chunk[0][1], "t1": chunk[-1][2] + 0.12})
for i in range(len(caps) - 1):          # no overlaps, no flicker gaps < 0.2 s
    if caps[i]["t1"] > caps[i + 1]["t0"] or caps[i + 1]["t0"] - caps[i]["t1"] < 0.2: caps[i]["t1"] = caps[i + 1]["t0"]
caps.append({"text": "Hey.", "t0": 44.62, "t1": 45.3, "style": "mar"})

CFG = {
    "vo": vo,
    "captions": caps,
    "arch": jload("ae/jsx/picks.json", {}),          # archival picks per shot (S01..S03), written after review
    "creators": jload("footage/creators/PICKS.json", {"sideshift": [], "sc": [], "lead": []}),
    "ui": jload("ui/png/MANIFEST.json", {}),
    "finals": jload("footage/finals/PICKS.json", {}),
    "cuts": jload("ae/jsx/cuts.json", {}),
    "fonts": jload("ae/jsx/fonts.json", {"year": "Oswald-Bold", "disp": "TWKLausanne-700", "dispM": "TWKLausanne-500", "ui": "Geist-SemiBold", "uiR": "Geist-Regular"}),
}
(P / "ae/jsx/config.jsx").write_text("var CFG = " + json.dumps(CFG) + ";\n")
print("config.jsx:", {k: (len(v) if hasattr(v, "__len__") else v) for k, v in CFG.items()})
