"""Offline stand-ins for the narrator takes, used only by `timeline.py config --demo`.

The real build reads character-level alignment JSON (ElevenLabs text-to-speech with timestamps) from audio/vo5/takes/.
That needs a paid API key, so the demo writes alignment files of the same shape from the script text, at a fixed speaking
rate with small pauses after punctuation. Timings are made up; the shape and the code path through timeline.py are real.
"""
import json
from pathlib import Path

LINES = {
    "VO_01": "For a hundred years... every era had one face that sold you something.",
    "VO_02": "Then it got expensive.",
    "VO_03": "Then it got famous.",
    "VO_04": "Then it got annoying.",
    "VO_05": "Then... regular people picked it up.",
    "VO_06": "Then it got polished again.",
    "VO_07": "And then... everyone learned to scroll.",
    "VO_08": "Here's what changed. The pitch used to have one face. Now... it needs hundreds.",
    "VO_09": "Because every buyer trusts someone different. The brands winning today test dozens of creators to find out who.",
    "VO_10": "But finding them, managing them, paying them? That's where brands break.",
    "VO_11": "SideShift. Post a campaign, and creators apply to you. They post from their own accounts. You see what's working. Payment's handled.",
    "VO_12": "Every creator you just saw is real. SideShift has over a million more.",
    "VO_13": "The pitch changed hands. Hire the people who hold it.",
}
CPS = 14.0                      # characters per second, roughly a calm narrator
PAUSE = {".": 0.35, ",": 0.15, "?": 0.35, "!": 0.3, "…": 0.0}

def alignment(text):
    """ElevenLabs-shaped alignment: characters + start/end seconds per character"""
    text = text.replace("...", "…")
    chars, st, en, t = [], [], [], 0.0
    for ch in text:
        d = 1.0 / CPS
        chars.append(ch); st.append(round(t, 3)); t += d; en.append(round(t, 3))
        t += PAUSE.get(ch, 0.0) if ch != "…" else 0.25
    return {"characters": chars, "character_start_times_seconds": st, "character_end_times_seconds": en}

def write(out_dir, takes):
    out = Path(out_dir); out.mkdir(parents=True, exist_ok=True)
    for vid, text in LINES.items():
        json.dump(alignment(text), open(out / f"{vid}_{takes[vid]}.json", "w"))
    return out
