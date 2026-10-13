#!/usr/bin/env python3
"""Trim every pick in footage/finals/PICKS.json (finished ads) to ProRes for AE: footage/finals/prores/<id>.mov
(window + 0.5 s pad each side, audio kept); writes mov/movIn back into PICKS.json."""
import json, subprocess
from pathlib import Path

P = Path(__file__).resolve().parents[1]
FF = __import__("os").environ.get("FFMPEG", "ffmpeg")
PF = P / "footage/finals/PICKS.json"
picks = json.load(open(PF))
out = P / "footage/finals/prores"; out.mkdir(exist_ok=True)
def walk(x):
    if isinstance(x, dict):
        if "src" in x and "in" in x and "dur" in x: yield x
        else:
            for v in x.values(): yield from walk(v)
    elif isinstance(x, list):
        for v in x: yield from walk(v)
for pk in walk(picks):
    a = max(0.0, pk["in"] - 0.5); dst = out / f"{pk['id']}.mov"
    if not dst.exists():
        subprocess.run([FF, "-v", "error", "-y", "-ss", f"{a:.3f}", "-i", pk["src"], "-t", f"{pk['dur'] + 1.0:.3f}",
                        "-vf", "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30",
                        "-c:v", "prores_ks", "-profile:v", "2", "-c:a", "pcm_s16le", "-ar", "48000", str(dst)], check=True)
    pk["mov"] = str(dst.relative_to(P)); pk["movIn"] = round(pk["in"] - a, 3)
    print(pk["id"])
json.dump(picks, open(PF, "w"), indent=1)
