#!/usr/bin/env python3
"""Era playback treatment for the jingle renders: audio/jingle/raw/JNG_<era>.wav -> audio/jingle/JNG_<era>.wav
(the speaker / medium each era was heard through). usage: jingle_fx.py [era ...]"""
import subprocess, sys
from pathlib import Path

P = Path(__file__).resolve().parents[1]
FF = __import__("os").environ.get("FFMPEG", "ffmpeg")
# filter on [0:a]; [1:a] is a noise bed generated per era (None = no bed)
FX = {
    "1898": ("aformat=channel_layouts=mono,highpass=f=420,lowpass=f=3200,vibrato=f=5.5:d=0.06,acompressor=threshold=0.2:ratio=3,volume=0.9",
             "anoisesrc=color=brown:amplitude=0.015"),
    "1932": ("aformat=channel_layouts=mono,highpass=f=300,lowpass=f=3000,acrusher=bits=10:mix=0.25,acompressor=threshold=0.15:ratio=4,volume=1.1",
             "anoisesrc=color=pink:amplitude=0.02"),
    "1955": ("aformat=channel_layouts=mono,highpass=f=220,lowpass=f=4800,equalizer=f=1800:t=q:w=1:g=5,asoftclip=type=tanh,volume=0.9",
             "anoisesrc=color=white:amplitude=0.004"),
    "1966": ("lowpass=f=9000,highpass=f=70,equalizer=f=250:t=q:w=1:g=2,volume=0.95", None),
    "1978": ("lowpass=f=11000,asoftclip=type=atan,vibrato=f=0.6:d=0.004,equalizer=f=120:t=q:w=1:g=3,volume=0.9", None),
    "1994": ("lowpass=f=9500,vibrato=f=3.8:d=0.006,acompressor=threshold=0.25:ratio=3,volume=0.95",
             "anoisesrc=color=white:amplitude=0.006,lowpass=f=7000"),
    "2003": ("lowpass=f=7500,acrusher=bits=8:samples=2:mix=0.5,volume=0.9", None),
    "2007": ("aformat=channel_layouts=mono,highpass=f=260,lowpass=f=6200,equalizer=f=900:t=q:w=1:g=4,volume=0.95",
             "anoisesrc=color=pink:amplitude=0.005"),
    "2012": ("lowpass=f=12500,volume=0.95", None),
    "2016": ("acompressor=threshold=0.08:ratio=6:attack=5:release=60:makeup=2,equalizer=f=60:t=q:w=1:g=3,equalizer=f=10000:t=q:w=1:g=3,alimiter=limit=0.9", None),
}

if __name__ == "__main__":
    for era in (sys.argv[1:] or list(FX)):
        flt, noise = FX[era]
        src = P / f"audio/jingle/raw/JNG_{era}.wav"; out = P / f"audio/jingle/JNG_{era}.wav"
        if noise:
            cmd = [FF, "-v", "error", "-y", "-i", str(src), "-f", "lavfi", "-i", noise,
                   "-filter_complex", f"[0:a]{flt}[m];[1:a]aformat=channel_layouts=mono[n];[m][n]amix=inputs=2:duration=first:normalize=0,aformat=channel_layouts=stereo",
                   "-ar", "48000", str(out)]
        else:
            cmd = [FF, "-v", "error", "-y", "-i", str(src), "-af", flt + ",aformat=channel_layouts=stereo", "-ar", "48000", str(out)]
        subprocess.run(cmd, check=True); print("fx", era)
