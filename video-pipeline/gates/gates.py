#!/usr/bin/env python3
"""Gates: pass/fail checks that code enforces, so rules don't depend on anyone remembering them.

Kit-agnostic. A kit's pipeline.py calls these between steps and stops on the first FAIL. Each gate returns
(ok: bool, lines: [str]) — lines say exactly what failed and where, so a fixer can act without re-deriving it.

  composition(index_html, rules)        banned assets, SFX when the kit says none, grade/vignette when not approved
  silences(voice_wav, max_s)            no pause in the cut voice longer than max_s (ignores the tail)
  spec(mp4, w, h, fps, dur, tol)        1080x1920, 30 fps, h264 + aac, expected length
  loudness(mp4, target, tol, max_tp)    integrated LUFS within tol of target, true peak under max_tp
  black(mp4, until)                     no black run >= 0.1 s before `until` (the end card is allowed to fade)
  flash(mp4, drop)                      no single frame darker than both neighbours by more than `drop` (YAVG)
  faces_vs_captions(mp4, caps, swift)   no caption line overlaps the speaker's face in the FINAL frame (Apple Vision on the
                                        render, so pushes / reframes are already applied)
  sync(mp4, hf_dir, qa_sync)            lip sync within 2 frames (qa_sync.py; inconclusive = warning, not fail)

  route_failure(gate, results, n, max)  not a gate: asks Jev (jev/tasks/qa_route) who should fix each failed check.
                                        Advisory only; returns [] if Jev is unreachable.

Rules come from the kit (pipeline.py RULES): Drew's standing feedback, in a form a script can check.
"""
import json, re, subprocess, tempfile
from pathlib import Path

import os, sys
HERE = Path(__file__).resolve().parent
FF, FP = os.environ.get("FFMPEG", "ffmpeg"), os.environ.get("FFPROBE", "ffprobe")

# Global bans from Drew's standing feedback (one rejected music bed, chime/sparkle SFX, airy whooshes)
BANNED_ASSETS = [r"lo-?fi-02", r"chime", r"shimmer", r"sparkle", r"whoosh-[12]\b"]
GRADE_CSS = r"filter\s*:[^;\"]*(contrast|saturate|sepia|hue-rotate)\(|vignette"


def composition(index_html, rules):
    html = Path(index_html).read_text()
    bad = []
    srcs = re.findall(r'src="([^"]+)"', html)
    for s in srcs:
        for pat in BANNED_ASSETS + rules.get("banned_assets", []):
            if re.search(pat, s, re.I):
                bad.append(f"banned asset {s} (matches {pat})")
    if rules.get("no_sfx"):
        for tag in re.findall(r"<audio[^>]*>", html):
            idv = (re.search(r'id="([^"]+)"', tag) or [None, ""])[1]
            if idv not in ("voice", "music", "vo"):
                bad.append(f"SFX present but kit is NO SFX: {tag[:90]}")
    if not rules.get("grade_approved"):
        for m in re.finditer(GRADE_CSS, html, re.I):
            ctx = html[max(0, m.start() - 60): m.end() + 20].replace("\n", " ")
            if "blurfill" not in ctx:                       # blurred carousel backdrop is not a grade
                bad.append(f"grade/vignette without approval: …{ctx}…")
    return not bad, bad or ["no banned assets, no SFX, no grade/vignette"]


def silences(voice_wav, max_s=0.30, db=-42):
    out = subprocess.run([FF, "-hide_banner", "-i", str(voice_wav), "-af", f"silencedetect=n={db}dB:d={max_s}", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    dur = float(re.search(r"Duration: (\d+):(\d+):([\d.]+)", out).groups()[2]) + 60 * float(
        re.search(r"Duration: (\d+):(\d+)", out).groups()[1])
    starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", out)]
    ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", out)]
    bad = [f"pause {e - s:.2f}s at {s:.2f}s" for s, e in zip(starts, ends) if s > 0.05 and e < dur - 0.6]
    return not bad, bad or [f"no pause over {max_s}s"]


def _probe(mp4):
    j = json.loads(subprocess.run([FP, "-v", "error", "-show_streams", "-show_format", "-of", "json", str(mp4)],
                                  capture_output=True, text=True, check=True).stdout)
    v = next(s for s in j["streams"] if s["codec_type"] == "video")
    a = next((s for s in j["streams"] if s["codec_type"] == "audio"), None)
    return v, a, float(j["format"]["duration"])


def spec(mp4, w=1080, h=1920, fps=30, dur=None, tol=0.15):
    v, a, d = _probe(mp4)
    bad = []
    if (v["width"], v["height"]) != (w, h): bad.append(f"size {v['width']}x{v['height']} != {w}x{h}")
    num, den = map(int, v["r_frame_rate"].split("/"))
    if abs(num / den - fps) > 0.01: bad.append(f"fps {num / den:.2f} != {fps}")
    if v["codec_name"] != "h264": bad.append(f"video codec {v['codec_name']}")
    if not a or a["codec_name"] != "aac": bad.append("audio is not AAC")
    if dur and abs(d - dur) > tol: bad.append(f"duration {d:.2f}s, expected {dur:.2f}s")
    return not bad, bad or [f"{w}x{h} {fps}fps h264/aac {d:.2f}s"]


def loudness(mp4, target=-14.0, tol=1.0, max_tp=-1.0):
    out = subprocess.run([FF, "-hide_banner", "-i", str(mp4), "-af", "ebur128=peak=true", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    i = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", out)[-1])
    tp = float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", out)[-1])
    bad = []
    if abs(i - target) > tol: bad.append(f"loudness {i} LUFS, target {target}±{tol}")
    if tp > max_tp: bad.append(f"true peak {tp} dBTP > {max_tp}")
    return not bad, bad or [f"{i} LUFS, TP {tp} dBTP"]


def black(mp4, until):
    out = subprocess.run([FF, "-hide_banner", "-i", str(mp4), "-vf", "blackdetect=d=0.1:pix_th=0.08", "-an", "-f", "null", "-"],
                         capture_output=True, text=True).stderr
    runs = [(float(a), float(b)) for a, b in re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", out)]
    bad = [f"black {a:.2f}-{b:.2f}s" for a, b in runs if a < until]
    return not bad, bad or ["no black frames"]


def flash(mp4, drop=60.0):
    """one-frame flash / dark frame: fail any single frame whose luma average (signalstats YAVG) sits more than `drop`
    below BOTH neighbours (seen once on a client ad: a clip ending on the cut frame showed the dark ground for one frame)"""
    out = subprocess.run([FF, "-hide_banner", "-i", str(mp4), "-vf", "signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-",
                          "-an", "-f", "null", "-"], capture_output=True, text=True).stdout
    y = [float(v) for v in re.findall(r"YAVG=([\d.]+)", out)]
    bad = [f"frame {i} ({i / 30:.3f}s): YAVG {y[i]:.1f} vs {y[i - 1]:.1f} / {y[i + 1]:.1f}"
           for i in range(1, len(y) - 1) if y[i] < y[i - 1] - drop and y[i] < y[i + 1] - drop]
    return not bad, bad or [f"{len(y)} frames, no single-frame dip over {drop:.0f}"]


def faces_vs_captions(mp4, caps, swift, max_cover=0.10):
    """caps: [{a, b, x, y, w, h, text}] in final-frame px (box of the caption line). Face boxes come from Apple Vision on
    the RENDER, so pushes and reframes are already applied. Fails when a face box covers > max_cover of a caption line's
    box (a line tucked beside the jaw touches the box edge; that is fine)."""
    with tempfile.TemporaryDirectory() as td:
        fj = Path(td) / "f.json"
        subprocess.run(["swift", str(swift), str(mp4), str(fj), "10"], capture_output=True, check=True)
        frames = json.loads(fj.read_text())["frames"]
    v_, _, _ = _probe(mp4)
    fw_, fh_ = int(v_["width"]), int(v_["height"])     # Vision boxes are normalised: scale by the render's real size (square VSL 2026-10-28)
    bad = []
    for c in caps:
        for f in frames:
            if not (c["a"] + 0.1 <= f["t"] <= c["b"] - 0.05) or not f.get("face"):
                continue
            fx, fy, fw, fh = (v * s for v, s in zip(f["face"], (fw_, fh_, fw_, fh_)))
            ox = max(0, min(c["x"] + c["w"], fx + fw) - max(c["x"], fx))
            oy = max(0, min(c["y"] + c["h"], fy + fh) - max(c["y"], fy))
            cover = ox * oy / (c["w"] * c["h"])
            if cover > max_cover:
                bad.append(f"caption '{c['text']}' ({c['a']:.2f}-{c['b']:.2f}s) is {cover:.0%} over the face at {f['t']:.1f}s "
                           f"(caption x{c['x']:.0f} y{c['y']} {c['w']:.0f}x{c['h']}, face x{fx:.0f} y{fy:.0f} {fw:.0f}x{fh:.0f})")
                break
    return not bad, bad or [f"{len(caps)} caption lines clear of the face"]


def sync(mp4, hf_dir, qa_sync, out_dir):
    r = subprocess.run([sys.executable, str(qa_sync), str(mp4), str(hf_dir), "--out", str(out_dir)], capture_output=True, text=True)
    tail = (r.stdout + r.stderr).strip().splitlines()[-3:]
    if r.returncode == 2:
        return True, ["INCONCLUSIVE (warning only): "] + tail
    return r.returncode == 0, tail


def route_failure(gate, results, n, max_tries):
    """Suggest who fixes each failed check, via Jev (jev/tasks/qa_route.json). Pass/fail stays with the gates above;
    this only routes. Returns lines like 'faces -> video-fixer (0.92)'; low confidence says 'review'. Never raises."""
    sys.path.insert(0, os.environ.get("JEV_DIR", "jev"))
    try:
        from jev import run_task
    except ImportError:
        return []
    out = []
    for label, (ok, lines) in results:
        if ok:
            continue
        try:
            r = run_task("qa_route", {"gate": gate, "check": label, "detail": lines, "try": n, "max_tries": max_tries},
                         item_id=f"{gate}/{label}")
        except Exception as e:  # advisory: a Jev outage must never block the pipeline
            out.append(f"{label} -> (jev unavailable: {str(e)[:80]})")
            continue
        d = r["decisions"]["route"]
        flag = "" if d["status"] == "act" else "  [unsure: main session decides]"
        real = r["decisions"]["real_problem"]
        note = "  [may be a flaky measurement]" if real["status"] == "no" else ""
        out.append(f"{label} -> {d['value']} ({d['confidence']:.2f}){flag}{note}")
    return out


# ---------------------------------------------------------------------------------------------------------------------
# --demo: run every gate that works offline on a synthetic clip with faults planted on purpose.
#   python gates/gates.py --demo
# Needs only ffmpeg/ffprobe (and numpy is NOT needed). Writes to a temp dir and deletes nothing of yours.
# ---------------------------------------------------------------------------------------------------------------------
def _demo():
    import shutil
    for tool in (FF, FP):
        if not shutil.which(tool):
            raise SystemExit(f"{tool} not found on PATH (set FFMPEG / FFPROBE to its full path)")
    td = Path(tempfile.mkdtemp(prefix="gates_demo_"))
    clip = td / "sample.mp4"
    # 6 s, 1080x1920, 30 fps. Planted faults:
    #   video: 0.3 s fully black at 2.0-2.3 s (black gate) + ONE black frame at 4.0 s (flash gate)
    #   audio: 440 Hz tone with a 1.5 s silent gap at 3.0-4.5 s (silences gate)
    vf = ("drawbox=x=0:y=0:w=iw:h=ih:color=black:t=fill:enable='between(t,2.0,2.3)+between(t,4.0,4.03)',format=yuv420p")
    af = "volume=7.5dB,volume=0:enable='between(t,3.0,4.5)'"
    subprocess.run([FF, "-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1080x1920:rate=30:duration=6",
                    "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=48000:duration=6", "-vf", vf, "-af", af,
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-c:a", "aac", "-b:a", "128k", str(clip)], check=True)
    good_html, bad_html = td / "good.html", td / "bad.html"
    good_html.write_text('<html><body><video src="assets/aroll.mp4"></video><audio id="voice" src="assets/voice.wav"></audio></body></html>')
    bad_html.write_text('<html><body><audio id="x" src="assets/ui-chime-3.mp3"></audio></body></html>')
    dur = _probe(clip)[2]

    # (label, expectation, result or skip reason)
    rows = []
    rows.append(("composition (clean html)", "PASS", composition(good_html, {"no_sfx": True})))
    rows.append(("composition (html with a chime)", "FAIL", composition(bad_html, {"no_sfx": True})))
    rows.append(("spec 1080x1920 30fps h264/aac", "PASS", spec(clip, dur=6.0)))
    rows.append(("loudness -14 LUFS (+-3)", "PASS", loudness(clip, target=-14.0, tol=3.0)))
    rows.append(("black frames", "FAIL", black(clip, until=dur)))
    rows.append(("single-frame flash", "FAIL", flash(clip)))
    rows.append(("silences over 0.3 s", "FAIL", silences(clip)))
    skipped = [("faces_vs_captions", "skipped (needs caption boxes + a real face on screen; Apple Vision tool is vision/face_track.swift, macOS only)"),
               ("sync (lip sync)", "skipped (needs an hf/ composition folder with the a-roll; see gates/qa_sync.py)"),
               ("route_failure (Jev)", "skipped (needs the Jev decision model, a paid service; advisory only)")]
    print(f"synthetic clip: {clip}  ({dur:.2f} s)")
    print(f"{'gate':34s} {'expected':9s} {'result':8s} detail")
    ok_all = True
    for label, exp, (ok, lines) in rows:
        res = "PASS" if ok else "FAIL"
        match = res == exp
        ok_all &= match
        print(f"{label:34s} {exp:9s} {res:8s} {lines[0][:90]}{'' if match else '   <-- UNEXPECTED'}")
    for label, why in skipped:
        print(f"{label:34s} {'-':9s} {'SKIP':8s} {why}")
    print("\nPlanted faults caught: black, flash, silences." if ok_all else "\nSomething behaved differently than expected.")
    shutil.rmtree(td, ignore_errors=True)
    return 0 if ok_all else 1


if __name__ == "__main__":
    if "--demo" in sys.argv:
        sys.exit(_demo())
    print(__doc__)
