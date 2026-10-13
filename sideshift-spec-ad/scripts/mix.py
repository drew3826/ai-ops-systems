#!/usr/bin/env python3
"""Mix the hero soundtrack (90 s) and mux it onto a render.
usage: mix.py [video.mov out.mp4]      (no args: just writes audio/mix_master.wav)
Buses: VO (narrator + the creator's own audio), MUS (jingle eras, hum, clean bed; ducked under VO), SFX. Master -14 LUFS / -1 dBTP."""
import json, subprocess, sys
from pathlib import Path
import numpy as np

P = Path(__file__).resolve().parents[1]
FF = __import__("os").environ.get("FFMPEG", "ffmpeg")
SR = 48000
DUR = 90.0
N = int(DUR * SR)
A = P / "audio"

_cache = {}
def load(f):
    f = str(f)
    if f not in _cache:
        raw = subprocess.run([FF, "-v", "error", "-i", f, "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        _cache[f] = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)
    return _cache[f]

def db(x): return 10 ** (x / 20)

bus = {k: np.zeros((N, 2)) for k in ("vo", "mus", "sfx")}
def put(b, src, at, sin=0.0, dur=None, gain=0.0, fi=0.008, fo=0.012):
    x = load(src); a = int(sin * SR); x = x[a:] if dur is None else x[a:a + int(dur * SR)]
    s = int(at * SR); x = x[:max(0, N - s)].copy()
    if not len(x): return
    nfi, nfo = min(len(x), int(fi * SR)), min(len(x), int(fo * SR))
    if nfi: x[:nfi] *= np.linspace(0, 1, nfi)[:, None]
    if nfo: x[-nfo:] *= np.linspace(1, 0, nfo)[:, None]
    bus[b][s:s + len(x)] += x * db(gain)

# ---- VO (chosen takes, same placements as the AE config) ----
cfg = json.load(open(P / "ae/jsx/config.jsx").read().split("=", 1)[1].rstrip(";\n")) if False else None
import re
cfg = json.loads(re.sub(r"^var CFG = |;\s*$", "", (P / "ae/jsx/config.jsx").read_text().strip()))
for vid, v in cfg["vo"].items():
    put("vo", A / f"vo/takes/{vid}_{v['take']}.mp3", v["at"], gain=0.0 if vid <= "VO_07" else -0.5)
# the lead creator's real "Hey." (0.80–1.45 s of her raw clip) on her post
MAR = __import__("os").environ.get("CREATOR_HEY_CLIP", "footage/creators/hey.mp4")   # raw clip of the lead creator (not included)
put("vo", MAR, 44.52, sin=0.80, dur=0.65, gain=-1.0, fi=0.03, fo=0.08)

# ---- the jingle: one continuous melody at 120 bpm; each era plays its arrangement from the same grid position ----
ERAS = [("1898", 0.0, 6.0), ("1932", 6.0, 10.0), ("1955", 10.0, 14.0), ("1966", 14.0, 18.0), ("1978", 18.0, 22.0),
        ("1994", 22.0, 26.0), ("2003", 26.0, 30.0), ("2007", 30.0, 34.0), ("2012", 34.0, 36.0), ("2016", 36.0, 42.4)]
EG = {"1898": -9, "1932": -5, "1955": -6, "1966": -7, "1978": -6, "1994": -6, "2003": -8, "2007": -6, "2012": -7, "2016": -4}
for era, t0, t1 in ERAS:
    put("mus", A / f"jingle/JNG_{era}.wav", t0, sin=8.0 + (t0 % 8.0), dur=t1 - t0, gain=EG[era], fi=0.006, fo=0.02 if era != "2016" else 0.005)
# swipe 1 kills the music mid-note
put("sfx", A / "sfx/SFX_TAPE_STOP.mp3", 42.33, dur=0.6, gain=-10)
# the hum: the lead creator's moment through the grid (bar-aligned: 46.0 is a bar line), then the last held note under the logo
HUM = A / "jingle/JNG_NOW.wav"
put("mus", HUM, 46.0, sin=0.0, dur=17.4, gain=-3, fi=0.3, fo=1.2)
put("mus", HUM, 85.0, sin=23.0, dur=2.6, gain=-4, fi=0.05, fo=1.0)
tnow = next(w[1] for w in cfg["vo"]["VO_08"]["words"] if w[0].lower().startswith("now")) + 0.02
# creator voices layering under the grid (real SideShift clips, low, staggered, building)
picks = json.load(open(P / "footage/creators/PICKS.json"))
voices = [p for p in picks["sideshift"] if p["id"] in ("travel_3", "finance_1", "tech_5", "tech_2", "education_3", "health_3")]
for i, p in enumerate(voices):
    put("mus", P / p["mov"], tnow - 0.2 + i * 0.3, sin=p["movIn"], dur=min(p["dur"], 4.2 - i * 0.3), gain=-27 + i * 1.2, fi=0.15, fo=0.4)
# clean minimal beat for SideShift → proof → CTA
put("mus", A / "music/bed_clean_a.mp3", 69.0, sin=0.0, dur=17.2, gain=-9, fi=0.02, fo=1.6)

# ---- SFX ----
S = lambda n: A / f"sfx/{n}.mp3"
put("sfx", S("SFX_CROWD_1898"), 0.0, dur=6.0, gain=-12, fi=0.0, fo=0.3)
put("sfx", S("SFX_PROJECTOR"), 0.0, dur=6.0, gain=-24, fo=0.2)
put("sfx", S("SFX_RADIO"), 6.0, dur=1.2, gain=-14)
put("sfx", S("SFX_TV_ON"), 10.0, dur=0.6, gain=-16)
put("sfx", S("SFX_VHS"), 22.0, dur=0.5, gain=-14)
put("sfx", S("SFX_WHOOSH_SOFT"), 25.6, dur=0.5, gain=-12)
put("sfx", S("SFX_DIALUP"), 26.0, dur=1.0, gain=-18, fo=0.2)
for i in range(12): put("sfx", S("SFX_POPUP"), 26.55 + i * 0.12, dur=0.35, gain=-17 - (i % 3))
put("sfx", S("SFX_CLICK"), 28.0, dur=1.4, gain=-14)
put("sfx", S("SFX_SHUTTER"), 34.0, dur=0.5, gain=-10)
for t in (42.4, 43.3, 44.1): put("sfx", S("SFX_SWIPE"), t - 0.05, dur=0.45, gain=-12)
tnow = next(w[1] for w in cfg["vo"]["VO_08"]["words"] if w[0].lower().startswith("now")) + 0.02   # grid multiplies on "Now"
W8 = cfg["vo"]["VO_08"]["words"]
def w8(x): return next(w[1] for w in W8 if w[0].lower().strip(".,").startswith(x))
tH = w8("hundreds")
for k, t in enumerate((w8("face") + 0.3, tnow, tnow + 0.45 * (tH - tnow), tH)): put("sfx", S("SFX_TILE"), t, dur=0.3, gain=-15 + k)
put("sfx", S("SFX_NOTIF_CHAOS"), 64.0, dur=5.0, gain=-9, fi=0.05, fo=0.06)
put("sfx", S("SFX_SUB"), 86.0, dur=3.0, gain=-6, fo=1.5)
for k, t in enumerate((40.0, 46.0, 69.0)): put("sfx", S("SFX_WHOOSH_SOFT"), t - 0.15, dur=0.5, gain=-16)

# ---- duck music + SFX beds under VO (smoothed envelope) ----
env = np.abs(bus["vo"]).max(axis=1)
win = int(0.03 * SR); env = np.convolve(env, np.ones(win) / win, "same")
gate = (env > 0.01).astype(float)
k = int(0.25 * SR); gate = np.convolve(gate, np.ones(k) / k, "same")      # 250 ms attack/release
duck = 1 - gate * (1 - db(-8))
bus["mus"] *= duck[:, None]

mix = bus["vo"] + bus["mus"] + bus["sfx"] * (1 - gate * (1 - db(-3)))[:, None]
raw = A / "mix_raw.wav"
import wave
pk = np.abs(mix).max() or 1
with wave.open(str(raw), "wb") as w:
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((mix / pk * 0.7 * 32767).astype("<i2").tobytes())
master = A / "mix_master.wav"
def lufs(f):
    e = subprocess.run([FF, "-hide_banner", "-i", str(f), "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    return float(e.rsplit("I:", 1)[1].split("LUFS")[0])
g = -14.0 - lufs(raw)
for _ in range(2):   # gain, then a brickwall at -1.2 dBFS; re-trim once since the limiter shaves a little
    subprocess.run([FF, "-v", "error", "-y", "-i", str(raw), "-af", f"volume={g:.2f}dB,alimiter=limit=0.87:level=disabled:attack=2:release=40", "-ar", str(SR), str(master)], check=True)
    g += -14.0 - lufs(master)
print("wrote", master.relative_to(P))
if len(sys.argv) > 2:
    subprocess.run([FF, "-v", "error", "-y", "-i", sys.argv[1], "-i", str(master), "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-crf", "17",
                    "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart", sys.argv[2]], check=True)
    print("wrote", sys.argv[2])
