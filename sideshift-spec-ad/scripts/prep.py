#!/usr/bin/env python3
"""Trim every creator pick in footage/creators/PICKS.json to a ProRes clip AE can read (AE hangs on H.264):
footage/creators/prores/<id>.mov (window + 0.5 s pad each side), and write mov/movIn back into PICKS.json."""
import json, subprocess
from pathlib import Path

P = Path(__file__).resolve().parents[1]
FF = __import__("os").environ.get("FFMPEG", "ffmpeg")
PF = P / "footage/creators/PICKS.json"
picks = json.load(open(PF))
out = P / "footage/creators/prores"; out.mkdir(exist_ok=True)
for grp in ("lead", "sc", "sideshift"):
    for pk in picks.get(grp, []):
        pid = pk.get("id") or pk["name"]
        src = pk["src"] if pk["src"].startswith("/") else str(P / pk["src"])
        a = max(0.0, pk["in"] - 0.5)
        dst = out / f"{pid}.mov"
        if not dst.exists():
            subprocess.run([FF, "-v", "error", "-y", "-ss", f"{a:.3f}", "-i", src, "-t", f"{pk['dur'] + 1.0:.3f}",
                            "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30",
                            "-c:v", "prores_ks", "-profile:v", "2", "-c:a", "pcm_s16le", "-ar", "48000", str(dst)], check=True)
        pk["mov"] = str(dst.relative_to(P)); pk["movIn"] = round(pk["in"] - a, 3); pk["id"] = pid
        print(grp, pid)
json.dump(picks, open(PF, "w"), indent=1)
