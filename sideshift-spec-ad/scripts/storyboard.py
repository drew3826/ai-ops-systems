#!/usr/bin/env python3
"""Storyboard page from a draft render (frames via ffmpeg) using the page builder in ../video-pipeline/scripts/storyboard.py (or $STORYBOARD_LIB).
usage: storyboard.py <render.mp4|mov> [--version N]  -> storyboard/index.html (+ frames/)"""
import argparse, json, os, shutil, subprocess, sys

P = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LIB = os.environ.get("STORYBOARD_LIB", os.path.normpath(os.path.join(P, "..", "video-pipeline", "scripts")))
sys.path.insert(0, LIB)
import storyboard as sb

ap = argparse.ArgumentParser(); ap.add_argument("video"); ap.add_argument("--version", type=int, default=1); a = ap.parse_args()
spec = json.load(open(os.path.join(P, "storyboard_beats.json"))); beats = spec["beats"]
cfg = json.loads(open(os.path.join(P, "ae/jsx/config.jsx")).read().strip()[len("var CFG = "):].rstrip(";"))
words = [w for v in cfg["vo"].values() for w in v["words"]] + [["Hey.", 44.62, 45.0]]
for b in beats:
    if "line" not in b:
        b["line"] = " ".join(w[0] for w in sorted(words, key=lambda w: w[1]) if b["start"] - 0.05 <= w[1] < b["end"] - 0.05)
total = 90.0
out = os.path.join(P, "storyboard"); fdir = os.path.join(out, "frames")
shutil.rmtree(fdir, ignore_errors=True); os.makedirs(fdir)
per = [sb.frame_times(b, total) for b in beats]
for b, ts in zip(beats, per):
    for extra in b.get("extra_frames", []): ts.append(extra)
    ts.sort()
got = {}
for k, t in enumerate(sorted({t for ts in per for t in ts})):
    name = f"f{k:03d}.jpg"
    subprocess.run([os.environ.get("FFMPEG", "ffmpeg"), "-v", "error", "-y", "-ss", f"{t:.3f}", "-i", a.video, "-frames:v", "1",
                    "-vf", f"scale={sb.FRAME_W}:-2:flags=lanczos", "-q:v", "4", os.path.join(fdir, name)], check=True)
    got[t] = f"frames/{name}"
size = (sb.FRAME_W, round(sb.FRAME_W * 1920 / 1080 / 2) * 2)
body = "\n".join(sb.beat_html(b, [(t, got[t]) for t in ts], size, 150) for b, ts in zip(beats, per))
strip = "".join(f'<a class="seg{" ai" if b.get("generated") else ""}" href="#{b["id"]}" style="flex:0 0 calc({100 * (b["end"] - b["start"]) / total:.3f}% - 2px)" '
                f'title="{b["id"]} · {sb.tc(b["start"])}" aria-label="Beat {b["id"]}"></a>' for b in beats)
open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(sb.page(spec["title"], a.version, total, beats, spec.get("needs") or [], body, strip))
json.dump(sorted(f"frames/{n}" for n in os.listdir(fdir)), open(os.path.join(out, "files.json"), "w"), indent=1)
print(f"storyboard v{a.version}: {len(beats)} beats, {len(got)} frames")
