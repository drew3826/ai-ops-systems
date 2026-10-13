#!/usr/bin/env python3
"""Deliver: per timeline, mix → mux the 9:16 master → 4:5 centre crop (y 285–1635) → out/ (or $FINALS_DIR).
usage: finish.py [v] [hero cut50 cut15]   (renders: ae/renders/final_<HERO|CUT50|CUT15>.mov)"""
import subprocess, sys
from pathlib import Path

P = Path(__file__).resolve().parents[1]
FF = __import__("os").environ.get("FFMPEG", "ffmpeg")
OUT = Path(__import__("os").environ.get("FINALS_DIR", P / "out"))
OUT.mkdir(parents=True, exist_ok=True)
ver = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1].startswith("v") else "v1"
names = [a for a in sys.argv[1:] if not a.startswith("v")] or ["hero", "cut50", "cut15"]
LABEL = {"hero": "90s Hero", "cut50": "50s Cutdown", "cut15": "15s Cutdown"}
sys.path.insert(0, str(P / "scripts"))
import timeline
for n in names:
    base = f"SideShift - The Pitch Changed Hands - {LABEL[n]}"
    v916 = OUT / f"{base} - 9x16 - {ver}.mp4"
    timeline.mix(n, str(P / f"ae/renders/final_{n.upper()}.mov"), str(v916))
    v45 = OUT / f"{base} - 4x5 - {ver}.mp4"
    subprocess.run([FF, "-v", "error", "-y", "-i", str(v916), "-vf", "crop=1080:1350:0:285", "-c:v", "libx264", "-crf", "17", "-preset", "medium",
                    "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", str(v45)], check=True)
    print("delivered", v916.name, "+", v45.name)
