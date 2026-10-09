#!/usr/bin/env python3
"""jcut: give an already-cut ad J-cuts, without touching the style's own cutter, audio or word timings.

  jcut.py <source-video> <cuts.json> <normal-cut.mp4> [-o out.mp4] [--lead 0.15] [--vf "<style grade>"] [--plan]

  source-video   the raw take the style's cutter cut from (source/footage.mp4)
  cuts.json      what the cutter wrote: {"keep": [[s, e], ...], "duration": .., "gain": ..}  (source seconds)
  normal-cut.mp4 the cutter's own output (source/aroll-cut.mp4 or hf/assets/aroll.mp4). Its AUDIO is stream-copied into the
                 result unchanged, and its video frame count/size are the targets, so captions and word times never move.
  -o             default <normal-cut>-jcut.mp4 next to the normal cut (pass a path outside projects/ for tests)
  --lead         seconds the incoming line's audio leads its picture (default 0.15, snapped to whole 30 fps frames)
  --vf           the style's video filter/grade, applied after the pieces are joined (e.g. the colorbalance..scale..format
                 chain from cut_grade.py). Default: scale to the normal cut's size, bt709, yuv420p.
  --plan         print the sync table only (still scans the source for hard cuts; cached next to -o)

How: the audio join of every keep range is where the normal cut puts it (cumulative keep durations, checked against the
cut's own audio length). Picture pieces read the SAME source second as the audio over them (source frame = output frame + off_i,
off_i = round(30 * (s_i - audio_join_i))), except the lead overlap: at each join the outgoing picture keeps running past
the kept range (source e .. e+lead) and the incoming picture starts `lead` later (source s+lead). First piece starts
normally, last piece ends at the normal cut's last frame.
Source hard cuts (a phone export from Edits/CapCut is pre-cut in the pauses; reel-kit's source_cuts/leads): a source cut
inside a join's lead window shortens that join's lead so the outgoing picture stops before the next take (it may become an
L-cut, picture a frame or two early); refuses if the incoming picture would start before the cut.
Sync is proven before encoding: every frame outside a lead overlap must read its audio's source second within half a frame.
Video is trimmed by start_frame/end_frame on a 30 fps CFR stream (LESSONS 2026-10-05), one ffmpeg run, H.264 yuv420p
crf 14 preset medium (cut_grade.py's settings), keyframe every 10 frames for HyperFrames seeking.
Needs numpy (for the source-cut scan).
"""
import argparse
import json
import math
import os
import subprocess
import sys

FPS = 30
MIN_PIECE = 2          # frames: a picture piece shorter than this is a flash, refuse instead


def die(msg):
    sys.exit(f"jcut: {msg}")


def probe(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path],
                       capture_output=True, text=True)
    if r.returncode:
        die(f"cannot read {path}: {r.stderr.strip()}")
    d = json.loads(r.stdout)
    v = next((s for s in d["streams"] if s["codec_type"] == "video"), None)
    a = next((s for s in d["streams"] if s["codec_type"] == "audio"), None)
    return v, a, d["format"]


def count_frames(path):
    r = subprocess.run(["ffprobe", "-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries",
                        "stream=nb_read_frames", "-of", "csv=p=0", path], capture_output=True, text=True)
    return int(r.stdout.strip().rstrip(","))


def audio_md5(path):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-map", "0:a:0", "-f", "md5", "-"], capture_output=True, text=True)
    return r.stdout.strip()


def source_cuts(src, cache):
    """hard cuts already in the source, as 30 fps frame numbers of the first frame of each new take (reel-kit source_cuts:
    frame-difference spikes at 90x160, > 18 and > 3x the local median). Cached next to the output."""
    key = f"{os.path.abspath(src)}|{os.path.getsize(src)}|{int(os.path.getmtime(src))}"
    if os.path.exists(cache):
        d = json.load(open(cache))
        if d.get("key") == key:
            return d["cuts"]
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-an", "-vf", f"fps={FPS},scale=90:160,format=gray",
                          "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    f = np.frombuffer(raw, np.uint8).reshape(-1, 160, 90).astype(np.float32)
    d = np.abs(np.diff(f, axis=0)).mean(axis=(1, 2))
    cuts = [k + 1 for k in range(len(d)) if d[k] > 18 and d[k] > 3 * np.median(d[max(0, k - 15):k + 15])]
    json.dump({"key": key, "cuts": cuts}, open(cache, "w"))
    return cuts


def plan(keep, N, lead, cuts, src_frames):
    """-> pieces [dict(i, p0, p1, off, join, lead, note)] on the output frame grid; picture frame f of piece i is source frame f+off.
    Audio join i = cumulative keep durations (frame-snapped J_i). Lead L_i in frames (< 0 = L-cut) per leads(): J_LEAD, or
    shorter when a source hard cut sits in the join's lead window."""
    n = len(keep)
    T, t = [], 0.0
    for s, e in keep:
        T.append(t)
        t += e - s
    J = [round(FPS * x) for x in T] + [min(N, round(FPS * t))]
    off = [round(FPS * (s - T[i])) for i, (s, e) in enumerate(keep)]
    Lreq = math.floor(lead * FPS + 0.5 + 1e-9)
    L, notes = [0] * n, [""] * n
    for i in range(1, n):
        b = J[i] + off[i - 1]                   # source frame right after the outgoing line's audio
        l = Lreq
        near = [c for c in cuts if b - Lreq <= c <= b + Lreq]
        if near:
            l = min(Lreq, near[0] - b)
            if J[i] + l + off[i] < near[-1]:
                die(f"join {i} (audio {J[i] / FPS:.3f}s): the next line's picture would start before the source cut at source "
                    f"{near[-1] / FPS:.3f}s; move the KEEP range in cuts.json")
            notes[i] = f"source cut @{near[0] / FPS:.3f}s: lead {Lreq}->{l}f" + ("  (L-cut)" if l < 0 else "")
        cap = J[i + 1] - J[i] - MIN_PIECE       # the incoming piece must stay alive
        if l > cap:
            l, notes[i] = max(cap, 0), notes[i] + f" short line: lead {Lreq}->{max(cap, 0)}f"
        if b + l > src_frames:                  # never read past the source end
            l, notes[i] = src_frames - b, notes[i] + " (source end)"
        L[i] = l
    P = [0] + [J[i] + L[i] for i in range(1, n)] + [N]
    pcs = []
    for i in range(n):
        if P[i + 1] - P[i] < MIN_PIECE:
            die(f"keep range {i} (audio {J[i] / FPS:.3f}s) leaves a {P[i + 1] - P[i]}-frame picture piece; lengthen it or lower --lead")
        if P[i] + off[i] < 0 or P[i + 1] + off[i] > src_frames:
            die(f"keep range {i}: picture would read outside the source (frames {P[i] + off[i]}..{P[i + 1] - 1 + off[i]} of {src_frames})")
        pcs.append(dict(i=i, p0=P[i], p1=P[i + 1], off=off[i], join=J[i], lead=L[i], note=notes[i]))
    return pcs, J, T, t


def prove_sync(pcs, J, T, keep, N):
    """every output frame outside a lead overlap reads its audio's source second within half a frame; the overlaps are
    exactly [J_i, P_i) (or [P_i, J_i) for an L-cut). Returns the worst drift in frames."""
    worst, n = 0.0, len(pcs)
    pic = [None] * N
    for p in pcs:
        for f in range(p["p0"], p["p1"]):
            pic[f] = p
    free = set()
    for p in pcs[1:]:
        free.update(range(min(p["join"], p["p0"]), max(p["join"], p["p0"])))
    k = 0
    for f in range(N):
        while k + 1 < n and f >= J[k + 1]:
            k += 1
        if f in free or f >= J[n]:                    # the lead overlap, or the tail hold after the last word
            continue
        drift = ((f + pic[f]["off"]) / FPS - (keep[k][0] + f / FPS - T[k])) * FPS
        if pic[f]["i"] != k:
            die(f"frame {f}: picture piece {pic[f]['i']} plays over audio of keep range {k} outside a lead overlap")
        worst = max(worst, abs(drift))
        if abs(drift) > 0.5 + 1e-3:
            die(f"LIP SYNC: output frame {f} is {drift:+.2f} frames off its audio. Fix cuts.json before encoding.")
    return worst


def table(pcs, cuts, worst):
    print(f"{'piece':>5} {'out start-end (s)':>19} {'out frames':>11} {'source start-end (s)':>22} {'audio join':>10} {'lead':>15}")
    for p in pcs:
        a, b = p["p0"] + p["off"], p["p1"] + p["off"]
        lead = "" if p["i"] == 0 else f"{p['lead'] / FPS:+.3f}s ({p['lead']:+d}f)"
        print(f"{p['i']:>5} {p['p0'] / FPS:8.3f}-{p['p1'] / FPS:<9.3f} {p['p0']:>5}-{p['p1']:<5} {a / FPS:9.3f}-{b / FPS:<10.3f}"
              f" {p['join'] / FPS:10.3f} {lead:>15} {p['note']}")
    print(f"source hard cuts at: {[round(c / FPS, 3) for c in cuts] or 'none'}")
    print(f"lip sync proven: every frame outside a lead overlap reads its audio's source second within {worst:.2f} frame (limit 0.5)")


def build(src, normal, out, pcs, vf, crf):
    n = len(pcs)
    fc = f"[0:v]setpts=PTS-STARTPTS,fps={FPS},split={n}" + "".join(f"[s{k}]" for k in range(n)) + ";"
    fc += "".join(f"[s{p['i']}]trim=start_frame={p['p0'] + p['off']}:end_frame={p['p1'] + p['off']},setpts=PTS-STARTPTS[v{p['i']}];"
                  for p in pcs)
    fc += "".join(f"[v{k}]" for k in range(n)) + f"concat=n={n}:v=1:a=0[c];[c]{vf}[v]"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", src, "-i", normal, "-filter_complex", fc, "-map", "[v]", "-map", "1:a:0",
                    "-c:v", "libx264", "-crf", str(crf), "-preset", "medium", "-pix_fmt", "yuv420p", "-g", "10", "-keyint_min", "10",
                    "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-r", str(FPS), "-fps_mode", "cfr",
                    "-c:a", "copy", "-movflags", "+faststart", out], check=True)


def main():
    ap = argparse.ArgumentParser(description="J-cut the picture of an already-cut ad; audio stream-copied from the normal cut")
    ap.add_argument("source")
    ap.add_argument("cuts")
    ap.add_argument("normal")
    ap.add_argument("-o", "--out")
    ap.add_argument("--lead", type=float, default=0.15)
    ap.add_argument("--vf")
    ap.add_argument("--crf", type=int, default=14)
    ap.add_argument("--plan", action="store_true")
    a = ap.parse_args()
    out = a.out or os.path.splitext(a.normal)[0] + "-jcut.mp4"
    keep = json.load(open(a.cuts))["keep"]
    if not keep or any(e <= s for s, e in keep):
        die("cuts.json keep ranges must be non-empty and s < e")
    nv, na, nf = probe(a.normal)
    sv, _, sf = probe(a.source)
    if not na:
        die("the normal cut has no audio stream to copy")
    W, H = int(nv["width"]), int(nv["height"])
    N = count_frames(a.normal)
    audio_dur = float(na.get("duration") or nf["duration"])
    total = sum(e - s for s, e in keep)
    if abs(audio_dur - total) > 0.15 or abs(N / FPS - total) > 3.5 / FPS:
        die(f"cuts.json (keep total {total:.3f}s) does not describe this cut (audio {audio_dur:.3f}s, {N} video frames = "
            f"{N / FPS:.3f}s); wrong cuts.json or a different cutter")
    src_frames = int(float(sv.get("duration") or sf["duration"]) * FPS + 0.5)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    cuts = source_cuts(a.source, os.path.abspath(out) + ".srccuts.json")
    pcs, J, T, _ = plan(keep, N, a.lead, cuts, src_frames)
    worst = prove_sync(pcs, J, T, keep, N)
    print(f"normal cut: {N} frames ({N / FPS:.3f}s) {W}x{H}, audio {audio_dur:.3f}s; source {src_frames} frames; "
          f"lead {a.lead}s = {math.floor(a.lead * FPS + 0.5 + 1e-9)} frames")
    table(pcs, cuts, worst)
    if a.plan:
        return
    build(a.source, a.normal, out, pcs, a.vf or f"scale={W}:{H}:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p", a.crf)
    ov, _, _ = probe(out)
    m, md_n, md_o = count_frames(out), audio_md5(a.normal), audio_md5(out)
    print(f"wrote {out}\n  video {m} frames (normal cut {N}), {ov['width']}x{ov['height']} {ov['pix_fmt']} {ov['r_frame_rate']}, "
          f"duration {float(ov['duration']):.4f}s vs {float(nv['duration']):.4f}s")
    print(f"  audio decoded md5  normal {md_n}\n                     jcut   {md_o}  ->  {'IDENTICAL' if md_n == md_o else 'DIFFERENT'}")
    if m != N or (int(ov["width"]), int(ov["height"])) != (W, H) or ov["r_frame_rate"] != f"{FPS}/1" or md_n != md_o:
        die("verification failed (frame count, size, fps or audio differs from the normal cut)")


if __name__ == "__main__":
    main()
