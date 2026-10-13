#!/usr/bin/env python3
"""Second-half music (v16): an upbeat hip-hop track that takes over at the SideShift reveal. It opens with a short build and DROPS
when the app opens (hero/cut50: S12 2.0 s; cut15: S13 start). Writes audio/music/score2_<tl>.mp3 + score2_<tl>.json {start, drop}.
usage: score2.py [hero cut50 cut15]"""
import json, subprocess, sys, time, urllib.request, urllib.error
from pathlib import Path
import numpy as np
P = Path(__file__).resolve().parents[1]; V = P.parents[1]; FF = __import__("os").environ.get("FFMPEG", "ffmpeg")
KEY = __import__("os").environ.get("ELEVENLABS_API_KEY", "")
sys.path.insert(0, str(P / "scripts")); import timeline as TLm
GLOBAL = ["upbeat modern hip-hop instrumental", "punchy crisp drums", "bouncy warm bass", "confident and fun", "bright modern production",
          "brand commercial energy", "builds to a big finish", "instrumental", "95 BPM", "key of F major"]
NEG = ["vocals", "rap", "vinyl crackle", "static", "hiss", "lo-fi", "silence", "long pauses", "breakdowns to silence", "chimes", "sparkle", "dark", "sad"]
BUILD = ["filtered drums building up", "rising tension", "anticipation", "snare roll into the drop"]
def plan(tl):
    segs, vo, total = TLm.layout(tl); at = {g["shot"]: g for g in segs}
    def st(sh, loc=0.0): g = at[sh]; return g["at"] + max(0.0, loc - g["lin"])
    if "S12" in at: drop = st("S12", 2.0)
    else: drop = st("S13")
    start = drop - 3.0          # ElevenLabs sections are >= 3 s: the build rises through the dark beat and the notification
    secs = [("Build", drop - start, BUILD), ("Drop", st("S16") - drop, ["the beat drops in full", "head-nodding groove", "energetic"]),
            ("Lift", st("S18") - st("S16"), ["bigger and brighter", "extra percussion", "confident build"]),
            ("Finale", total + 2.8 - st("S18"), ["big finish", "resolves on a final hit and short tail"])]
    return start, drop, secs
def gen(tl):
    start, drop, secs = plan(tl)
    body = {"model_id": "music_v1", "composition_plan": {"positive_global_styles": GLOBAL, "negative_global_styles": NEG,
            "sections": [{"section_name": n, "duration_ms": max(3000, int(round(d * 1000))), "positive_local_styles": pos, "negative_local_styles": [], "lines": []} for n, d, pos in secs]}}
    req = urllib.request.Request("https://api.elevenlabs.io/v1/music?output_format=mp3_44100_192", data=json.dumps(body).encode(),
                                 headers={"xi-api-key": KEY, "content-type": "application/json"})
    for a in range(4):
        try: data = urllib.request.urlopen(req, timeout=600).read(); break
        except urllib.error.HTTPError as e:
            if a < 3 and e.code in (429, 500, 502, 503): time.sleep(15); continue
            raise SystemExit(f"{tl}: {e.code} {e.read().decode()[:300]}")
    f = P / f"audio/music/score2_{tl}.mp3"; f.write_bytes(data)
    # find the drop in the file: the biggest energy jump within the first ~3 s after 0.5 s
    raw = subprocess.run([FF, "-v", "error", "-i", str(f), "-ac", "1", "-ar", "8000", "-f", "f32le", "-"], capture_output=True).stdout
    x = np.frombuffer(raw, np.float32); sr = 8000; hop = int(0.05 * sr)
    e = np.array([20 * np.log10(np.sqrt((x[i:i + hop] ** 2).mean()) + 1e-9) for i in range(0, min(len(x), 4 * sr), hop)])
    k = max(range(10, len(e) - 6), key=lambda i: e[i:i + 6].mean() - e[i - 6:i].mean())
    fdrop = k * 0.05
    json.dump({"start_cut": round(drop - fdrop, 3), "drop_cut": round(drop, 3), "drop_file": round(fdrop, 3), "planned_start": round(start, 3)}, open(f.with_suffix(".json"), "w"))
    print(tl, "drop in file at", round(fdrop, 2), "s -> track starts at cut", round(drop - fdrop, 2), flush=True)
for tl in (sys.argv[1:] or ["hero", "cut50", "cut15"]): gen(tl)
