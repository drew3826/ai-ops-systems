"""Spectral flatness / high-band share per half second, to hear-check-by-numbers for static or hiss in a stretch of audio.
usage: noisecheck.py <ffmpeg> file t0 t1   |   noisecheck.py --demo
flatness is near 0 for a clean tone and rises toward 1 for noise; hf is the share of energy above 6 kHz."""
import os, subprocess, sys, tempfile
import numpy as np

def check(FF, f, t0, t1):
    raw = subprocess.run([FF, "-v", "error", "-ss", str(t0), "-t", str(t1 - t0), "-i", f, "-ac", "1", "-ar", "32000", "-f", "f32le", "-"], capture_output=True).stdout
    x = np.frombuffer(raw, np.float32); sr = 32000
    out = []
    for i in range(0, len(x) - sr // 2, sr // 2):
        w = x[i:i + 2048] * np.hanning(2048); S = np.abs(np.fft.rfft(w)) + 1e-9
        flat = np.exp(np.mean(np.log(S))) / np.mean(S)              # spectral flatness: ~0 tonal, ->1 noise/static
        hf = S[int(6000 / sr * 2048):].sum() / S.sum()              # share of energy above 6 kHz
        out.append((t0 + i / sr, flat, hf))
    print(f.split("/")[-1], " ".join(f"{t:.1f}:{a:.2f}/{b:.2f}" for t, a, b in out))
    return out

if __name__ == "__main__":
    if sys.argv[1] == "--demo":
        FF = os.environ.get("FFMPEG", "ffmpeg"); f = os.path.join(tempfile.mkdtemp(prefix="noisecheck_demo_"), "tone_then_static.wav")
        subprocess.run([FF, "-v", "error", "-y", "-f", "lavfi", "-t", "3", "-i", "sine=frequency=440:sample_rate=44100", "-f", "lavfi", "-t", "3",
                        "-i", "anoisesrc=color=white:amplitude=0.3:sample_rate=44100", "-filter_complex", "[0][1]concat=n=2:v=0:a=1", f], check=True)
        r = check(FF, f, 0, 6)
        print("clean half (0-3 s) max flatness %.2f, static half (3-6 s) min flatness %.2f" % (max(a for t, a, b in r if t < 2.5), min(a for t, a, b in r if t >= 3)))
    else:
        check(sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4]))
