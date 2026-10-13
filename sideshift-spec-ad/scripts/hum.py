#!/usr/bin/env python3
"""JNG_NOW fallback hum: a real sustained 'mmm' (ElevenLabs SFX, steady ~291 Hz) re-pitched onto the jingle melody
with TD-PSOLA (keeps the voice's formants), one octave down so it sits in a relaxed humming range.
usage: hum.py [src.mp3] -> audio/jingle/JNG_NOW.wav (LOOPS phrases + a held final note)
Replace with the creator's real voice memo (MAR_HUM) when it arrives."""
import subprocess, sys, wave
from pathlib import Path
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from jingle import MELODY, B   # same tune, same tempo

P = Path(__file__).resolve().parents[1]
FF = __import__("os").environ.get("FFMPEG", "ffmpeg")
SR = 44100
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else P / "audio/jingle/hum_note_1.mp3"
LOOPS = 3

raw = subprocess.run([FF, "-v", "error", "-i", str(SRC), "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
x = np.frombuffer(raw, np.float32).astype(np.float64)
x = x[int(.25 * SR):int(4.6 * SR)]                       # steady middle of the note
F0 = 291.0
T0 = SR / F0
# analysis marks: strongest positive peak in each period
marks = []
i = int(T0)
while i < len(x) - 2 * T0:
    seg = x[int(i - T0 / 2):int(i + T0 / 2)]
    marks.append(int(i - T0 / 2) + int(np.argmax(seg)))
    i = marks[-1] + int(T0)
marks = np.array(marks)

def midi_hz(m): return 440 * 2 ** ((m - 69) / 12)

# target pitch curve (Hz per sample) with short glides + gentle vibrato, and an amplitude envelope
phrase = 16 * B
total = phrase * LOOPS + 1.6
n = int(total * SR)
f = np.zeros(n); amp = np.zeros(n)
notes = []
for k in range(LOOPS):
    for b0, key, d in MELODY:
        notes.append((k * phrase + b0 * B, key - 12, d * B))
notes[-1] = (notes[-1][0], notes[-1][1], notes[-1][2] + 1.4)        # hold the final note
rng = np.random.default_rng(7)
for j, (t0, key, d) in enumerate(notes):
    a, b = int(t0 * SR), min(n, int((t0 + d) * SR))
    hz = midi_hz(key) * 2 ** (rng.normal(0, 8) / 1200)                 # human: a few cents off
    f[a:b] = hz
    env = np.ones(b - a)
    att, rel = int(.035 * SR), int(.06 * SR)
    env[:att] = np.linspace(.35 if j else 0, 1, att)                   # legato: notes don't fully restart
    if b - a > rel: env[-rel:] = np.linspace(1, .55, rel)
    amp[a:b] = env * (0.9 + 0.1 * rng.random())
# glide: smooth the step curve over ~45 ms
g = int(.045 * SR); kern = np.hanning(g); kern /= kern.sum()
lf = np.convolve(np.log(np.maximum(f, 1)), kern, "same"); f = np.exp(lf)
t = np.arange(n) / SR
f *= 2 ** ((np.sin(2 * np.pi * 5.2 * t) * 14 * np.clip((t % 1.0) / .4, 0, 1)) / 1200)  # late-onset vibrato
amp = np.convolve(amp, np.hanning(int(.02 * SR)) / (np.hanning(int(.02 * SR)).sum()), "same")

# TD-PSOLA synthesis
y = np.zeros(n + SR)
pos = 0.0; ai = 0; direction = 1
while pos < n:
    hz = f[int(pos)]
    T = SR / hz
    m = marks[ai]
    L = int(T0)
    lo, hi = m - L, m + L
    if lo >= 0 and hi < len(x):
        grain = x[lo:hi] * np.hanning(hi - lo)
        s = int(pos) - L
        if s >= 0: y[s:s + len(grain)] += grain
    pos += T
    ai += direction                                # walk the source ping-pong so it never runs out
    if ai >= len(marks) - 1 or ai <= 0: direction *= -1; ai += 2 * direction
y = y[:n] * amp
y = y / (np.abs(y).max() or 1) * 0.8
out = P / "audio/jingle/JNG_NOW.wav"
# phone mic: a touch of low cut, nothing else
tmp = out.with_suffix(".raw.wav")
with wave.open(str(tmp), "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((y * 32767).astype("<i2").tobytes())
subprocess.run([FF, "-v", "error", "-y", "-i", str(tmp), "-af", "highpass=f=110,lowpass=f=9000,aformat=channel_layouts=stereo", "-ar", "48000", str(out)], check=True)
tmp.unlink()
print("wrote", out.relative_to(P), round(total, 1), "s")
