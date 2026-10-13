"""Find silent stretches in generated music / mixes.   usage: gapcheck.py <ffmpeg> file.mp3 [...]   |   gapcheck.py --demo

Half-second windows quieter than -36 dB (after the first and last 2 s) are reported. The AI music model sometimes renders a
section as near-silence; this catches it so the score can be regenerated.
"""
import os, shutil, subprocess, sys, tempfile
import numpy as np

def check(FF, f):
    raw = subprocess.run([FF, "-v", "error", "-i", f, "-ac", "1", "-ar", "8000", "-f", "f32le", "-"], capture_output=True).stdout
    x = np.frombuffer(raw, np.float32); sr = 8000; T = len(x) / sr
    gaps = [round(t / 2, 1) for t in range(4, int((T - 4) * 2)) if 20 * np.log10(np.sqrt((x[int(t / 2 * sr):int((t / 2 + .5) * sr)] ** 2).mean()) + 1e-9) < -36]
    print(f.split("/")[-1], round(T, 1), "GAPS at", gaps if gaps else "none")
    return gaps

def demo():
    FF = os.environ.get("FFMPEG", "ffmpeg")
    if not shutil.which(FF): raise SystemExit("ffmpeg not found (set FFMPEG=/path/to/ffmpeg)")
    d = tempfile.mkdtemp(prefix="gapcheck_demo_")
    bad, good = os.path.join(d, "score_with_gap.wav"), os.path.join(d, "score_clean.wav")
    tone = lambda f, t: ["-f", "lavfi", "-t", str(t), "-i", f"sine=frequency={f}:sample_rate=44100"]
    # 12 s: tone 0-5, SILENCE 5-6.5, tone 6.5-12
    subprocess.run([FF, "-v", "error", "-y", *tone(220, 5), "-f", "lavfi", "-t", "1.5", "-i", "anullsrc=r=44100:cl=mono", *tone(330, 5.5),
                    "-filter_complex", "[0][1][2]concat=n=3:v=0:a=1", bad], check=True)
    subprocess.run([FF, "-v", "error", "-y", *tone(220, 6), *tone(330, 6), "-filter_complex", "[0][1]concat=n=2:v=0:a=1", good], check=True)
    print("synthetic score with a 1.5 s silent gap planted at 5.0-6.5 s, and a clean control:")
    g1, g2 = check(FF, bad), check(FF, good)
    print("PASS: gap caught, control clean" if g1 and not g2 else "FAIL")
    sys.exit(0 if g1 and not g2 else 1)

if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--demo": demo()
    for f in sys.argv[2:]: check(sys.argv[1], f)
