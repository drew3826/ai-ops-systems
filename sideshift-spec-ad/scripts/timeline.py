#!/usr/bin/env python3
"""Timelines for the hero and the cutdowns: which shot windows play when, where each VO line lands, captions,
and the soundtrack mix. Every sound cue is defined relative to its SHOT (shot-local seconds), so any cut that
re-uses a window of a shot gets that window's sound, and the jingle stays on its 120 bpm grid in the cut's own time.

usage: timeline.py config [--demo]   write ae/jsx/cuts.json (segments + captions per timeline, read by gen_config)
                                     --demo: offline, stand-in VO alignments, writes demo_out/cuts.json instead
       timeline.py mix NAME [video out.mp4]   NAME = hero | cut50 | cut15 -> audio/mix_NAME.wav (+ mux)
"""
import json, math, os, re, subprocess, sys, wave
from pathlib import Path
import numpy as np

P = Path(__file__).resolve().parents[1]
FF = os.environ.get("FFMPEG", "ffmpeg")
SR = 48000
A = P / "audio"

# hero shot starts (must match build.jsx PLAN) and lengths
# v5: era shots lengthened so each period voice gets a clear moment (Drew: "fine if it goes longer")
_DUR = [("S01", 6.0), ("S02", 4.0), ("S03", 4.0), ("S04", 5.1), ("S05", 4.0), ("S06", 4.0), ("S07", 5.3), ("S08", 4.5), ("S09", 2.0),
        ("S10", 5.15), ("S11", 6.0), ("S12", 4.0), ("S13", 6.0), ("S14", 7.0), ("S15", 5.0), ("S16", 10.0), ("S17", 5.5), ("S18", 4.0)]
SHOTS, _t = [], 0.0
for _s, _d in _DUR: SHOTS.append((_s, round(_t, 3), _d)); _t += _d
START = {s: t for s, t, d in SHOTS}
ERA = {"S01": "1898", "S02": "1932", "S03": "1955", "S04": "1966", "S05": "1978", "S06": "1994", "S07": "2003", "S08": "2007", "S09": "2012", "S10": "2016"}
EG = {"1898": -9, "1932": -5, "1955": -6, "1966": -7, "1978": -6, "1994": -6, "2003": -8, "2007": -6, "2012": -7, "2016": -4}

# VO lines: (shot, shot-local start)  — hero placements; take chosen in VO_TAKE
VO_AT = {"VO_01": ("S01", 1.5), "VO_02": ("S04", 0.2), "VO_03": ("S05", 0.5), "VO_04": ("S07", 0.3), "VO_05": ("S08", 0.3),
         "VO_06": ("S10", 2.85), "VO_07": ("S10", 4.4), "VO_08": ("S12", 2.1), "VO_09": ("S14", 0.3), "VO_10": ("S15", 0.3),
         "VO_11": ("S16", 0.5), "VO_12": ("S17", 0.3), "VO_13": ("S18", 0.6)}
VO_TAKE = {"VO_01": 1, "VO_02": 1, "VO_03": 1, "VO_04": 1, "VO_05": 2, "VO_06": 2, "VO_07": 2, "VO_08": 2, "VO_09": 2,
           "VO_10": 2, "VO_11": 1, "VO_12": 2, "VO_13": 2}
VO_DIR = "audio/vo5/takes"          # v12: the narrator (a voice clone of a team member, made with consent; VOICE_ID_NARRATOR) reads the whole ad

# timelines: list of (shot, local_in, dur). vo: "auto" (lines whose shot is present; a line whose start falls outside its
# window moves to the window start) or an explicit list of line ids.
TL = {
    "hero": {"segs": [(s, 0.0, d) for s, t, d in SHOTS], "vo": "auto"},
    "cut50": {"segs": [("S01", 0.0, 4.0), ("S03", 0.0, 2.0), ("S05", 0.6, 2.0), ("S06", 0.6, 2.0), ("S08", 0.3, 2.0),
                       ("S10", 2.6, 2.55), ("S11", 0.0, 6.0), ("S12", 0.0, 4.0), ("S13", 0.0, 5.8), ("S14", 0.0, 6.95),
                       ("S15", 0.0, 5.0), ("S16", 0.0, 9.8), ("S18", 0.0, 4.0)],
              "vo": ["VO_01", "VO_03", "VO_04", "VO_05", "VO_06", "VO_07", "VO_08", "VO_09", "VO_10", "VO_11", "VO_13"],
              "vo_move": {"VO_04": ("S06", 0.3)}},
    "cut15": {"segs": [("S06", 0.5, 2.0), ("S11", 2.1, 3.0), ("S13", 3.2, 3.0), ("S15", 0.3, 2.0), ("S16", 3.6, 2.0), ("S18", 0.0, 3.6)],
              "vo": ["VO_13"]},
}

def cfg_vo_words():
    return json.loads(re.sub(r"^var CFG = |;\s*$", "", (P / "ae/jsx/config.jsx").read_text().strip()))["vo"]

def align(vid):
    a = json.load(open(P / VO_DIR / f"{vid}_{VO_TAKE[vid]}.json"))
    out, cur, ws = [], "", None
    for ch, s, e in zip(a["characters"], a["character_start_times_seconds"], a["character_end_times_seconds"]):
        if ch.isspace():
            if cur: out.append([cur, ws, we]); cur = ""
            continue
        if not cur: ws = s
        cur += ch; we = e
    if cur: out.append([cur, ws, we])
    out = [w for w in out if not (w[0].startswith("[") and w[0].endswith("]"))]     # v3 delivery tags aren't words
    for w in out: w[0] = w[0].replace("...", "…") if w[0].endswith("...") else w[0]
    return out

def layout(name):
    """segments with cut times + VO placements (cut seconds)"""
    t = TL[name]; segs = []; c = 0.0
    for s, li, d in t["segs"]:
        segs.append({"shot": s, "lin": li, "dur": d, "at": round(c, 3)}); c += d
    total = round(c, 3)
    where = {g["shot"]: g for g in segs}
    vo = {}
    ids = list(VO_AT) if t["vo"] == "auto" else t["vo"]
    for vid in ids:
        shot, loc = t.get("vo_move", {}).get(vid, VO_AT[vid])
        if shot not in where: continue
        g = where[shot]
        if vid in t.get("vo_move", {}): at = g["at"] + loc
        else: at = g["at"] + max(0.0, loc - g["lin"]) if g["lin"] <= loc < g["lin"] + g["dur"] else g["at"] + 0.15
        vo[vid] = round(at, 3)
    # never overlap two narrator lines: push a line to start after the previous one ends + 0.12 s
    prev_end = -1
    for vid in sorted(vo, key=lambda k: vo[k]):
        ln = align(vid)[-1][2]
        if vo[vid] < prev_end + 0.12: vo[vid] = round(prev_end + 0.12, 3)
        prev_end = vo[vid] + ln
    return segs, vo, total

# one accent word per caption (SideShift style: Instrument Serif italic); first match wins
ACCENT = ["hundred", "expensive", "famous", "annoying", "regular", "polished", "scroll", "hundreds", "one", "different", "dozens",
          "break", "million", "sideshift", "apply", "own", "working", "handled", "real", "changed", "hold", "trusts", "winning", "brands"]
LIGHT = {"S16": (0.0, 99), "S18": (0.0, 99)}          # shot-local spans on SideShift's light pages -> ink captions

def captions(name):
    segs, vo, total = layout(name)
    caps = []
    def emit(chunk):
        words = [x[0] for x in chunk]
        acc = -1
        for key in ACCENT:
            hit = [i for i, w in enumerate(words) if re.sub(r"[^a-z']", "", w.lower()) == key]
            if hit: acc = hit[0]; break
        caps.append({"text": " ".join(words), "t0": round(chunk[0][1], 3), "t1": round(chunk[-1][2] + 0.12, 3),
                     "w": [round(x[1], 3) for x in chunk], "acc": acc})
    for vid, at in sorted(vo.items(), key=lambda kv: kv[1]):
        clause = []
        ws = [[w[0], at + w[1], at + w[2]] for w in align(vid)]
        for i, w in enumerate(ws):
            clause.append(w)
            if w[0][-1] in ".,?!" or i == len(ws) - 1:
                # clauses up to 6 words stay whole; longer ones split into balanced halves (no orphans)
                parts = [clause] if len(clause) <= 6 else [clause[:(len(clause) + 1) // 2], clause[(len(clause) + 1) // 2:]]
                if len(clause) > 12: parts = [clause[:len(clause) // 3], clause[len(clause) // 3: 2 * len(clause) // 3], clause[2 * len(clause) // 3:]]
                for pt in parts: emit(pt)
                clause = []
    caps.sort(key=lambda q: q["t0"])
    for i in range(len(caps) - 1):
        if caps[i]["t1"] > caps[i + 1]["t0"] or caps[i + 1]["t0"] - caps[i]["t1"] < 0.2: caps[i]["t1"] = caps[i + 1]["t0"]
    spans = [(q["t0"], q["t1"]) for q in caps]
    for g in segs:
        for pid, plist in PERIOD.items():
            sh, lt, sin, dur, gn = plist[-1]
            if sh != g["shot"] or not (g["lin"] <= lt < g["lin"] + g["dur"]): continue
            a0 = g["at"] + lt - g["lin"]; a1 = min(a0 + dur, g["at"] + g["dur"])
            free = [(a0, a1)]                          # the largest stretch with no narrator caption on screen
            for (s0, s1) in spans:
                nxt = []
                for (f0, f1) in free:
                    if s1 <= f0 or s0 >= f1: nxt.append((f0, f1))
                    else:
                        if s0 - 0.05 > f0: nxt.append((f0, s0 - 0.05))
                        if s1 + 0.05 < f1: nxt.append((s1 + 0.05, f1))
                free = nxt
            a0, a1 = max(free, key=lambda f: f[1] - f[0]) if free else (0, 0)
            if a1 - a0 >= 0.7:
                txt = PTEXT[pid]
                if a1 - a0 < 1.6: txt = re.split(r"(?<=[!?.…])\s", txt)[0]          # short window: first clause only
                caps.append({"text": "\u201c" + txt + "\u201d", "t0": round(a0, 3), "t1": round(a1, 3), "w": [round(a0, 3)], "acc": -1, "style": "period"})
    caps.sort(key=lambda q: q["t0"])
    for q in caps:                                    # ink on the light SideShift pages
        for g in segs:
            if g["shot"] in LIGHT and g["at"] <= q["t0"] < g["at"] + g["dur"]:
                lo = g["at"] + max(0, LIGHT[g["shot"]][0] - g["lin"])
                if q["t0"] >= lo - 0.05: q["light"] = True
    return [c for c in caps if c["t0"] < total]

# ---------------- mix ----------------
_cache = {}
def load(f):
    f = str(f)
    if f not in _cache:
        raw = subprocess.run([FF, "-v", "error", "-i", f, "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        _cache[f] = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(np.float64)
    return _cache[f]
def db(x): return 10 ** (x / 20)

def shot_cues(shot, words8):
    """sound cues for one shot, shot-local: (bus, src, local_t, src_in, dur, gain, fi, fo, kind)
    kind 'jingle' = src_in is recomputed from cut time; 'cont:<offset>' = continuous bed whose src_in = offset + local"""
    S = lambda n: A / f"sfx/{n}.mp3"; c = []
    d_ = dict(SHOTS_D)[shot]
    if shot in ERA:   # the score heard through each era's speaker; opens up to full range at "Now"
        c.append(("mus", None, 0.0, 0, d_, SG.get(ERA[shot], -2), 0.006, 0.02, "score:" + ERA[shot]))
    elif shot == "S11": c.append(("mus", None, 0.0, 0, 5.45, 0, 0.006, 4.0, "score:"))           # v16: slow fade after "learned to scroll", gone by the lock
    elif shot in ("S12", "S13", "S14", "S15", "S16", "S17", "S18"): pass                         # v16: the hip-hop track (score2) carries the second half
    else: c.append(("mus", None, 0.0, 0, d_, 0, 0.01, 0.01, "score:"))
    if shot == "S01": c += [("sfx", S("SFX_CROWD_1898"), 0, 0, 6, -12, 0, .3, ""), ("sfx", S("SFX_PROJECTOR"), 0, 0, 6, -24, .01, .2, "")]
    if shot == "S02": c += [("sfx", S("SFX_RADIO"), 0, 0, 1.2, -14, .008, .012, "")]
    if shot == "S03": c += [("sfx", S("SFX_TV_ON"), 0, 0, .6, -16, .008, .012, "")]
    if shot == "S06": c += [("sfx", S("SFX_VHS"), 0, 0, .5, -14, .008, .012, ""), ("sfx", S("SFX_WHOOSH_SOFT"), 3.6, 0, .5, -12, .008, .012, "")]
    if shot == "S07":
        c += [("sfx", S("SFX_DIALUP"), 0, 0, 1.0, -18, .008, .2, ""), ("sfx", S("SFX_CLICK"), 2.0, 0, 1.4, -14, .008, .012, "")]
        c += [("sfx", S("SFX_POPUP"), .55 + i * .12, 0, .35, -17 - (i % 3), .008, .012, "") for i in range(12)]
    if shot == "S09": c += [("sfx", S("SFX_SHUTTER"), 0, 0, .5, -10, .008, .012, "")]
    if shot == "S10": c += [("sfx", S("SFX_WHOOSH_SOFT"), 3.85, 0, .5, -16, .008, .012, "")]
    if shot == "S11":                                                                           # v16: a quiet drone grows in the dark after the lock
        c += [("sfx", A / "sfx/SFX_SUSPENSE_rev.wav", 5.45, 1.45, 0.55, -12, .03, .01, "")]
        c += [("sfx", S("SFX_SWIPE"), t - .05, 0, .45, -12, .008, .012, "") for t in (2.4, 3.3, 4.1)]

    if shot == "S13":
        v8 = CFGVO["VO_08"]; S13 = dict((a, b) for a, b, c in SHOTS)["S13"]
        w = lambda x: next(q[1] for q in v8["words"] if q[0].lower().strip(".,").startswith(x)) - S13
        tnow, th = w("now") + .02, w("hundreds")
        for k, t in enumerate((w("face") + .3, tnow, tnow + .45 * (th - tnow), th)):
            c.append(("sfx", S("SFX_TILE"), t, 0, .3, -15 + k, .008, .012, ""))
        for i, p in enumerate([]):          # v10: creator-voice layer removed (read as static when exposed)
            c.append(("mus", P / p["mov"], tnow - .2 + i * .3, p["movIn"], min(p["dur"], 4.2 - i * .3), -38 + i * 0.8, .25, .5, ""))
    for pid, plist in PERIOD.items():
        for sh, lt, sin, dur, g in plist:
            if sh == shot: c.append(("per", A / f"period/{pid}_fx.wav", lt, sin, dur, g, .02, .06, ""))
    if shot == "S12": c += [("sfx", A / "sfx/SFX_SUSPENSE_rev.wav", 0.0, 2.0, 0.8, -12, .01, .2, ""),      # the drone keeps growing under the build
                            ("sfx", S("SFX_PING_SOLO"), 0.8, 0, 1.5, -5, .005, .4, ""),                  # the notification on the phone
                            ("sfx", S("SFX_TAP"), 1.5, 0.15, 0.25, -8, .002, .05, ""),                    # the tap
                            ("sfx", S("SFX_SUB"), 2.0, 0, 2.5, -12, .005, 1.2, "")]                      # the drop as the app opens           # v13: the SideShift notification pings in
    if shot == "S15": c += [("sfx", S("SFX_WHOOSH_SOFT"), 4.85, 0, .5, -16, .008, .012, "")]       # v11: no notification pile-up

    if shot == "S18":
        c += [("sfx", S("SFX_SUB"), 0.3, 0, 3.0, -9, .008, 1.5, "")]
    return c

SCORE_BPM = 106     # v11: option 2, minimal electronic (106 bpm)
PER_TRIM = -3.0     # v6: Drew, "a tiny bit quieter"
# period "recordings" (scripts/period.py): (shot, local start, src in, dur, gain dB) — they play under the narrator, ducked
PERIOD = {"P1898": [("S01", 0.05, 0.0, 4.3, -2)], "P1932": [("S02", 0.25, 0.0, 3.76, -1)], "P1955": [("S03", 0.0, 0.27, 3.75, -2)],
          "P1966": [("S04", 1.6, 0.0, 3.5, -2)], "P1978": [("S05", 1.9, 0.0, 1.25, 0)], "P1994": [("S06", 0.35, 0.0, 2.8, -2)],
          "P2003": [("S07", 1.6, 0.0, 3.5, -3)], "P2007": [("S08", 2.7, 3.1, 1.7, -2)],
          "P2016": [("S10", 0.05, 0.2, 2.75, -3)]}
PTEXT = {"P1898": "Step right up, folks! One bottle, and you'll never be the same!", "P1932": "Friends… there's one soap the whole family trusts.",
         "P1955": "Just one bar… and sparkling! Isn't that something?", "P1966": "Gentlemen… this is the campaign.", "P1978": "Feel the glow.",
         "P1994": "But wait, there's more! Call now!", "P2003": "Congratulations! You are today's lucky winner!",
         "P2007": "This is actually really good?", "P2016": "Hey guys! Use my code for twenty percent off!"}

SG = {"1898": -6, "1932": -3, "1955": -4, "1966": -3, "1978": -2, "1994": -3, "2003": -5, "2007": -3, "2012": -2, "2016": -1}
def score_file(tl, era):
    """the timeline's score, or its era-speaker version (same timing; filters from jingle_fx.FX)"""
    import os
    opt = os.environ.get("SCORE_OPT")                    # audition alternative scores (score.py opt ...)
    base = A / (f"music/opt_{opt}_{tl}.mp3" if opt else f"music/score_{tl}.mp3")
    if not era: return base
    if era == "lp":                                       # muffled / underwater version for the suspense build
        out = A / f"music/score_{tl}_lp.wav"
        if not out.exists(): subprocess.run([FF, "-v", "error", "-y", "-i", str(base), "-af", "lowpass=f=380,lowpass=f=380,volume=0.9", "-ar", "48000", str(out)], check=True)
        return out
    out = A / (f"music/opt_{opt}_{tl}_{era}.wav" if opt else f"music/score_{tl}_{era}.wav")
    if not out.exists():
        sys.path.insert(0, str(P / "scripts")); from jingle_fx import FX
        flt, noise = FX[era]; flt = flt.replace("vibrato=f=5.5:d=0.06,", "vibrato=f=5.5:d=0.02,")
        if noise:
            cmd = [FF, "-v", "error", "-y", "-i", str(base), "-f", "lavfi", "-i", noise, "-filter_complex",
                   f"[0:a]{flt}[m];[1:a]aformat=channel_layouts=mono[n];[m][n]amix=inputs=2:duration=first:normalize=0,aformat=channel_layouts=stereo", "-ar", "48000", str(out)]
        else:
            cmd = [FF, "-v", "error", "-y", "-i", str(base), "-af", flt + ",aformat=channel_layouts=stereo", "-ar", "48000", str(out)]
        subprocess.run(cmd, check=True)
    return out
SHOTS_D = [(s, d) for s, t, d in SHOTS]

def mix(name, video=None, out_mp4=None):
    global CFGVO, VOICES, FIN
    CFGVO = cfg_vo_words()
    FIN = json.load(open(P / "footage/finals/PICKS.json"))
    picks = json.load(open(P / "footage/creators/PICKS.json"))
    VOICES = [p for p in picks["sideshift"] if p["id"] in ("travel_3", "finance_1", "tech_5", "tech_2", "education_3", "health_3")]
    segs, vo, total = layout(name)
    N = int(total * SR)
    bus = {k: np.zeros((N, 2)) for k in ("vo", "mus", "sfx", "per")}
    def put(b, src, at, sin, dur, gain, fi, fo):
        x = load(src); a = int(max(0, sin) * SR); x = x[a:a + int(dur * SR)]
        s = int(at * SR)
        if s < 0: x = x[-s:]; s = 0
        x = x[:max(0, N - s)].copy()
        if not len(x): return
        nfi, nfo = min(len(x), int(fi * SR)), min(len(x), int(fo * SR))
        if nfi: x[:nfi] *= np.linspace(0, 1, nfi)[:, None]
        if nfo: x[-nfo:] *= np.linspace(1, 0, nfo)[:, None]
        bus[b][s:s + len(x)] += x * db(gain)
    for g in segs:
        lo, hi = g["lin"], g["lin"] + g["dur"]
        for b, src, lt, sin, dur, gain, fi, fo, kind in shot_cues(g["shot"], None):
            a, e = max(lt, lo), min(lt + dur, hi)
            if e <= a: continue
            at = g["at"] + (a - lo)
            if kind.startswith("score:"):
                era = kind[6:]; s_in = at
                if era == "@bar": era = ""; bar = 4 * 60 / SCORE_BPM; s_in = math.ceil(at / bar) * bar     # re-enter on a downbeat
                src = score_file(name, era)
                if g["shot"] == "S18": s_in = at - 4 * 60 / SCORE_BPM      # end card: step back one bar so the score resolves on the final frame
            elif kind.startswith("cont:"): s_in = float(kind[5:]) + a
            else: s_in = sin + (a - lt)
            cut_fi = fi if a == lt else 0.006; cut_fo = fo if e == lt + dur else 0.01
            put(b, src, at, s_in, e - a, gain, cut_fi, cut_fo)
    s2 = A / f"music/score2_{name}.mp3"                   # v16: second-half hip-hop, last 3 s of its build then the drop on the app opening
    if s2.exists():
        j = json.load(open(s2.with_suffix(".json")))
        put("mus", s2, j["start_cut"], j["file_in"], total - j["start_cut"], -1.0, 1.6, 1.2)
    for vid, at in vo.items():
        put("vo", P / VO_DIR / f"{vid}_{VO_TAKE[vid]}.mp3", at, 0, 30, 0.0, 0.008, 0.012)
    env = np.abs(bus["vo"]).max(axis=1)
    env = np.convolve(env, np.ones(int(.03 * SR)) / int(.03 * SR), "same")
    gate = np.convolve((env > 0.01).astype(float), np.ones(int(.25 * SR)) / int(.25 * SR), "same")
    # narrator-only gate for the period voices (the 'vo' bus also holds the finished-ad hook audio)
    m = bus["vo"] + bus["mus"] * (1 - gate * (1 - db(-8)))[:, None] + bus["sfx"] * (1 - gate * (1 - db(-3)))[:, None] \
        + bus["per"] * db(PER_TRIM) * (1 - gate * (1 - db(-10)))[:, None]
    raw = A / f"mix_{name}_raw.wav"; master = A / f"mix_{name}.wav"
    pk = np.abs(m).max() or 1
    with wave.open(str(raw), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes((m / pk * .7 * 32767).astype("<i2").tobytes())
    def lufs(f):
        e = subprocess.run([FF, "-hide_banner", "-i", str(f), "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
        return float(e.rsplit("I:", 1)[1].split("LUFS")[0])
    g = -14.0 - lufs(raw)
    for _ in range(2):
        subprocess.run([FF, "-v", "error", "-y", "-i", str(raw), "-af", f"volume={g:.2f}dB,alimiter=limit=0.87:level=disabled:attack=2:release=40", "-ar", str(SR), str(master)], check=True)
        g += -14.0 - lufs(master)
    print(f"{name}: {total:.1f}s, {len(vo)} VO lines -> {master.relative_to(P)}")
    if video:
        subprocess.run([FF, "-v", "error", "-y", "-i", video, "-i", str(master), "-map", "0:v", "-map", "1:a", "-c:v", "libx264", "-crf", "17",
                        "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k", "-shortest", "-movflags", "+faststart", out_mp4], check=True)
        print("wrote", out_mp4)

if __name__ == "__main__":
    if sys.argv[1] == "config":
        demo = "--demo" in sys.argv
        out_json = P / "ae/jsx/cuts.json"
        if demo:
            # offline: no ElevenLabs takes needed. Stand-in alignments go to a temp dir, cuts.json to demo_out/ (the real one is untouched)
            import tempfile
            sys.path.insert(0, str(P / "scripts")); import demo_vo
            VO_DIR = str(demo_vo.write(tempfile.mkdtemp(prefix="pitch_vo_"), VO_TAKE))
            out_json = P / "demo_out/cuts.json"; out_json.parent.mkdir(exist_ok=True)
        out = {}
        for n in TL:
            segs, vo, total = layout(n)
            out[n] = {"segs": segs, "vo": vo, "total": total, "captions": captions(n)}
            print(f"{n:6s} {total:7.2f} s  {len(segs):2d} segments  {len(out[n]['captions']):2d} captions  VO lines: {len(vo)}")
        json.dump(out, open(out_json, "w"), indent=1)
        print("wrote", out_json.relative_to(P))
    elif sys.argv[1] == "mix":
        mix(sys.argv[2], *(sys.argv[3:5] if len(sys.argv) > 4 else (None, None)))
