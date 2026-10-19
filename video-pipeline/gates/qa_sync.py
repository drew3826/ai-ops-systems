#!/usr/bin/env python3
"""Generic QA for a finished render of any HyperFrames ad kit: cut sheets + lip-sync drift. Needs only the render and the
hf/ folder (index.html with the cut a-roll <video id="aroll" ...> and the voice <audio ...>). No timeline.json.
  1. cuts: every picture change in the render (low-res grayscale frame-difference spikes, like reel-kit cut.source_cuts),
     the last frame before and the first frame after, 8 pairs per sheet -> <out>/cuts_<n>.jpg, frame number and time burned
     in. Read them: no flash frame, no wrong frame, no doubled head. Single-frame flashes are also flagged in the report.
  2. lip sync: for ~3 s windows across the a-roll's span, the motion signal of the render (mean abs frame difference,
     high-passed, a few regions) is cross-correlated with the same signal of the a-roll file at the mapped time
     (t - data-start) * rate + data-media-start, lags -8..+8 frames -> picture lag. The audio envelope of the render vs
     the voice file at its mapped time -> audio lag. Sync error = picture lag - audio lag (frames; + = picture late).
     Windows where the picture correlation is weak (graphics, full-screen B-roll over the speaker, static) are
     inconclusive, not failed. Motion-signal correlation, not pixel equality, so punch-ins and split layouts still work.
  PASS: every confident window within +-max-drift frames and >= 50% of windows confident. FAIL: a confident window
  outside it. INCONCLUSIVE: too few confident windows. Exit 0 / 1 / 2. Writes report.md + report.json.
Run: python qa_sync.py <render.mp4> <hf-dir> [--video-id aroll[,id2]] [--audio-id ID] [--out DIR] [--max-drift 2] [--step 2.0]
     [--win 3.0] [--min-conf 0.5]     (out default: <hf-dir>/../qa/sync/)
Audio default: an <audio> whose id/src says voice/vo/narration, else the longest that is not music/sfx, else the longest.
Positive = picture or audio later than the source. Needs numpy + Pillow (no scipy).
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))

LAG = 8                  # picture lags searched, frames each way
SIDE = 192               # longest side of the analysis frames
AH = 4                   # audio envelope hops per frame (quarter-frame lag resolution)
SLACK = 0.3             # frames of measurement noise allowed on top of --max-drift (a real 3 f slip reads ~3.0)
MARGIN = 0.3             # s kept clear of the clip ends so every lag has data


def run(cmd, text=False):
    return subprocess.run(cmd, capture_output=True, text=text, check=True).stdout


def probe(path):
    j = json.loads(run(["ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path], True))
    v = next((s for s in j["streams"] if s["codec_type"] == "video"), None)
    a = next((s for s in j["streams"] if s["codec_type"] == "audio"), None)
    fps = 30.0
    if v:
        n, d = v.get("avg_frame_rate", "30/1").split("/")
        fps = float(n) / float(d) if float(d) and float(n) else float(v.get("r_frame_rate", "30/1").split("/")[0])
    dur = float(j["format"].get("duration") or 0)
    return {"w": v and int(v["width"]), "h": v and int(v["height"]), "fps": fps, "dur": dur, "audio": a is not None}


def parse_media(html_path):
    """every <video>/<audio> tag in index.html -> dict(tag, id, src, start, dur, ms, rate)"""
    html = open(html_path, encoding="utf-8", errors="replace").read()
    out = []
    for m in re.finditer(r"""<(video|audio)\b((?:[^>"']|"[^"]*"|'[^']*')*)>""", html, re.I):
        at = {k.lower(): (v[1:-1] if v[:1] in "\"'" else v)
              for k, v in re.findall(r"""([\w:-]+)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)""", m.group(2))}
        if not at.get("src") or at.get("data-start") is None:
            continue
        f = lambda k, d: float(at.get(k, d))  # noqa: E731
        out.append({"tag": m.group(1).lower(), "id": at.get("id", ""), "src": at["src"], "start": f("data-start", 0),
                    "dur": f("data-duration", 0), "ms": f("data-media-start", 0), "rate": f("data-playback-rate", 1) or 1.0})
    return out


def pick_audio(auds, audio_id):
    if audio_id:
        hit = [a for a in auds if a["id"] == audio_id]
        if not hit:
            sys.exit(f"no <audio id={audio_id}> in index.html (have: {[a['id'] for a in auds]})")
        return hit[0]
    key = lambda a: a["dur"]  # noqa: E731
    voice = [a for a in auds if re.search(r"voice|\bvo\b|narr|speech|dialog", a["id"] + " " + a["src"], re.I)]
    quiet = [a for a in auds if not re.search(r"music|bed|bgm|sfx|\bsx|score|song", a["id"] + " " + a["src"], re.I)]
    return max(voice or quiet or auds, key=key)


def gray_frames(path, w, h, fps, t0=0.0, dur=None, cover=None):
    """grayscale frames at a fixed fps, frame i = time t0 + i/fps (first PTS pinned to 0, so offsets don't slip)"""
    vf = f"fps={fps}:start_time=0"
    if cover:                                                 # mimic object-fit: cover at the render's size
        vf += f",scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h}"
    else:
        vf += f",scale={w}:{h}"
    cmd = ["ffmpeg", "-v", "error", "-nostdin"] + (["-ss", f"{t0:.4f}"] if t0 else []) + (["-t", f"{dur:.4f}"] if dur else []) + \
          ["-i", path, "-an", "-vf", vf + ",format=gray", "-f", "rawvideo", "-"]
    return np.frombuffer(run(cmd), np.uint8).reshape(-1, h, w)


def envelope(path, hop_hz, t0=0.0, dur=None):
    """RMS envelope (sqrt-compressed) at hop_hz, entry j = time t0 + j/hop_hz; also returns the first-PTS-pinned decode"""
    cmd = ["ffmpeg", "-v", "error", "-nostdin"] + (["-ss", f"{t0:.4f}"] if t0 else []) + (["-t", f"{dur:.4f}"] if dur else []) + \
          ["-i", path, "-vn", "-ac", "1", "-ar", "16000", "-af", "aresample=async=1:first_pts=0", "-f", "f32le", "-"]
    x = np.frombuffer(run(cmd), np.float32)
    n = 16000 / hop_hz
    k = int(len(x) / n)
    idx = (np.arange(k + 1) * n).astype(int)
    e = np.sqrt(np.array([np.mean(x[idx[i]:idx[i + 1]] ** 2) if idx[i + 1] > idx[i] else 0 for i in range(k)]))
    return np.convolve(e, [.25, .5, .25], "same")


def motion(frames, regions):
    """mean abs frame difference per region; entry k = change from frame k-1 to k (entry 0 = 0)"""
    out = {}
    d = np.abs(np.diff(frames.astype(np.float32), axis=0))
    for name, (y0, y1, x0, x1) in regions.items():
        H, W = frames.shape[1:]
        s = d[:, int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)].mean(axis=(1, 2))
        out[name] = np.concatenate([[0], s])
    return out


def hp(x, n=31):
    """high-pass (drop camera pushes / slow zooms) and clip the spikes so one hard cut can't carry a window"""
    x = np.asarray(x, np.float64)
    n |= 1
    x = x - np.convolve(np.pad(x, n // 2, mode="edge"), np.ones(n) / n, "valid")
    c = np.percentile(np.abs(x), 98) or 1.0
    return np.clip(x, -c, c)


def pearson(a, b):
    a, b = a - a.mean(), b - b.mean()
    d = np.sqrt((a * a).sum() * (b * b).sum())
    return float((a * b).sum() / d) if d > 1e-12 else 0.0


def mapped(series, t0, rate_hz, n_out, fps_out, seg, nan_outside=True):
    """series entry j is at media time t0 + j/rate_hz. Render sample k -> media (k/fps - start)*rate + ms, linear interp;
    NaN outside the clip's span on the render timeline or outside the decoded series"""
    t = np.arange(n_out) / fps_out
    tau = (t - seg["start"]) * seg["rate"] + seg["ms"]
    pos = (tau - t0) * rate_hz
    ok = (t >= seg["start"]) & (t < seg["start"] + seg["dur"]) & (pos >= 0) & (pos <= len(series) - 1)
    v = np.interp(pos, np.arange(len(series)), series)
    v[~ok] = np.nan
    return v


def windows(seg, fps, n, win, step):
    """[(k0, k1)] render frame windows inside the clip, MARGIN clear of its ends"""
    a = max(seg["start"], 0) + MARGIN
    b = min(seg["start"] + seg["dur"], n / fps) - MARGIN
    out, t = [], a
    while t + win <= b + 1e-6:
        out.append((int(round(t * fps)), int(round((t + win) * fps))))
        t += step
    if not out and b - a >= 1.0:
        out.append((int(round(a * fps)), int(round(b * fps))))
    return out


def detect_cuts(f):
    """frame-difference spikes (cut.source_cuts' rule, a bit more sensitive); returns [(first new frame, size, flash)]"""
    ff = f.astype(np.float32)
    d = np.abs(np.diff(ff, axis=0)).mean(axis=(1, 2))
    hit = [k for k in range(len(d)) if d[k] > 10 and d[k] > 3 * np.median(d[max(0, k - 15):k + 15])]
    out, i = [], 0
    while i < len(hit):                                       # spikes within 2 frames = one event (dissolve, flash)
        j = i
        while j + 1 < len(hit) and hit[j + 1] - hit[j] <= 2:
            j += 1
        k = max(hit[i:j + 1], key=lambda x: d[x])
        flash = False
        if hit[j] == hit[i] + 1 and i + 1 <= j:               # in and straight out again: the frame in between is a flash
            a = hit[i]
            flash = bool(a + 2 < len(ff) and float(np.abs(ff[a + 2] - ff[a]).mean()) < 0.35 * min(d[a], d[a + 1]))
        out.append((k + 1 if not flash else hit[i] + 1, float(d[k]), flash))
        i = j + 1
    return out


def cut_sheets(render, cuts, info, out, per=8):
    from PIL import Image, ImageDraw, ImageFont
    w, h, fps = info["w"], info["h"], info["fps"]
    tw, th = (180, 320) if h >= w else (320, 180)
    need = sorted({x for c, _, _ in cuts for x in (c - 1, c) if x >= 0})
    if not need:
        return []
    img = {}
    for b0 in range(0, len(need), 40):          # batches: one select over 100+ frames exceeds ffmpeg's expression limit (Revival VSL, 2026-10-28)
        part = need[b0:b0 + 40]
        sel = "+".join(f"eq(n\\,{x})" for x in part)
        raw = run(["ffmpeg", "-v", "error", "-nostdin", "-i", render, "-an", "-vf", f"select='{sel}',scale={tw}:{th}",
                   "-fps_mode", "passthrough", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"])
        img.update(zip(part, np.frombuffer(raw, np.uint8).reshape(-1, th, tw, 3)))
    try:
        font = ImageFont.load_default(size=15)
    except TypeError:
        font = ImageFont.load_default()
    cols = 4 if h >= w else 2
    sheets = []
    for n in range(0, len(cuts), per):
        grp = cuts[n:n + per]
        rows = -(-len(grp) // cols)
        cw, ch = 2 * tw + 12, th + 24
        sh = Image.new("RGB", (cols * cw, rows * ch), (24, 24, 24))
        dr = ImageDraw.Draw(sh)
        for i, (c, mag, flash) in enumerate(grp):
            x0, y0 = (i % cols) * cw, (i // cols) * ch
            for j, fi in enumerate((c - 1, c)):
                if fi in img:
                    sh.paste(Image.fromarray(img[fi]), (x0 + j * (tw + 4), y0 + 22))
                dr.text((x0 + j * (tw + 4) + 3, y0 + 5),
                        f"{'before' if j == 0 else 'after '} f{fi} {fi / fps:.2f}s", fill=(255, 255, 255), font=font)
            if flash:
                dr.text((x0 + 2 * tw - 40, y0 + 5), "FLASH?", fill=(255, 80, 80), font=font)
        p = os.path.join(out, f"cuts_{n // per}.jpg")
        sh.save(p, quality=88)
        sheets.append({"path": p, "cuts": [{"frame": c, "time": round(c / fps, 3), "diff": round(m, 1), "flash": fl} for c, m, fl in grp]})
    return sheets


REGIONS = {"centre": (0.12, 0.62, 0.15, 0.85), "full": (0, 1, 0, 1), "lower": (0.5, 1, 0, 1), "upper": (0, 0.5, 0, 1)}
SRC_REGIONS = {"centre": REGIONS["centre"], "full": REGIONS["full"]}


def picture_lags(render_frames, info, segs, win, step, root):
    fps = info["fps"]
    rm = {k: hp(v) for k, v in motion(render_frames, REGIONS).items()}
    n = len(render_frames)
    rows = []
    for seg in segs:
        path = os.path.realpath(os.path.join(root, seg["src"]))
        pi = probe(path)
        t0 = max(seg["ms"] - 1.0, 0.0)
        span = seg["dur"] * seg["rate"] + (seg["ms"] - t0) + 1.5
        sf = gray_frames(path, render_frames.shape[2], render_frames.shape[1], pi["fps"], t0, span, cover=True)
        sm = {k: hp(v) for k, v in motion(sf, SRC_REGIONS).items()}
        sm_map = {k: mapped(v, t0, pi["fps"], n, fps, seg) for k, v in sm.items()}
        for k0, k1 in windows(seg, fps, n, win, step):
            best = (0.0, -9.0, 0.0, "")
            for rn, r in rm.items():
                for sn, s in sm_map.items():
                    lag, pk, mg, _ = win_lag(r, s, k0, k1)
                    if pk > best[1]:
                        best = (lag, pk, mg, f"{rn}/{sn}")
            seg_t = (k0 / fps - seg["start"]) * seg["rate"] + seg["ms"]
            rows.append({"k0": k0, "k1": k1, "t": round(k0 / fps, 2), "media_t": round(seg_t, 2), "seg": seg["id"],
                         "pic_lag": round(best[0], 2), "pic_conf": round(best[1], 3), "pic_margin": round(best[2], 3), "pic_region": best[3]})
    return rows


def win_lag(r, s, k0, k1):
    """lag of window [k0,k1) of render signal r against the mapped source signal s (needs LAG frames of s on each side)"""
    lags = np.arange(-LAG, LAG + 1)
    rr = r[k0:k1]
    cs = []
    for L in lags:
        a, b = k0 - L, k1 - L
        if a < 0 or b > len(s):
            cs.append(np.nan)
            continue
        ss = s[a:b]
        cs.append(pearson(rr, ss) if not np.isnan(ss).any() else np.nan)
    return peak(lags, np.array(cs), 1)


def peak(lags, cs, unit):
    if np.all(np.isnan(cs)):
        return 0.0, 0.0, 0.0, cs
    k = int(np.nanargmax(cs))
    lag = float(lags[k])
    if 0 < k < len(cs) - 1 and not np.isnan(cs[k - 1]) and not np.isnan(cs[k + 1]):
        den = cs[k - 1] - 2 * cs[k] + cs[k + 1]
        if den < 0:
            lag += 0.5 * (cs[k - 1] - cs[k + 1]) / den
    far = [c for L, c in zip(lags, cs) if abs(L - lags[k]) > 1.5 * unit and not np.isnan(c)]
    return lag, float(cs[k]), float(cs[k] - max(far)) if far else 0.0, cs


def audio_lags(render, info, aud, wins, root):
    """audio envelope of the render vs the voice file at its mapped time, per picture window -> {(k0,k1): (lag frames, conf, margin)}"""
    fps = info["fps"]
    hz = fps * AH
    er = hp(envelope(render, hz), 9 * AH)
    path = os.path.realpath(os.path.join(root, aud["src"]))
    ev = envelope(path, hz)
    em = mapped(ev, 0.0, hz, len(er), hz, aud)
    em = np.where(np.isnan(em), np.nan, em)
    ev_hp = em.copy()
    good = ~np.isnan(em)
    ev_hp[good] = hp(em[good], 9 * AH)
    out = {}
    lags = np.arange(-LAG * AH, LAG * AH + 1)
    for k0, k1 in wins:
        a, b = int(k0 / fps * hz), int(k1 / fps * hz)
        cs = []
        for L in lags:
            if a - L < 0 or b - L > len(ev_hp) or b > len(er):
                cs.append(np.nan)
                continue
            ss = ev_hp[a - L:b - L]
            cs.append(pearson(er[a:b], ss) if not np.isnan(ss).any() else np.nan)
        lag, pk, mg, _ = peak(lags, np.array(cs), 1)
        out[(k0, k1)] = (lag / AH, pk, mg)
    return out


def verdict(rows, max_drift, min_conf):
    conf = [r for r in rows if r["confident"]]
    bad = [r for r in conf if abs(r["error"]) > max_drift + SLACK]
    frac = len(conf) / len(rows) if rows else 0.0
    if bad:
        return "FAIL", 1, frac
    if not rows or frac < 0.5:
        return "INCONCLUSIVE", 2, frac
    return "PASS", 0, frac


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("render")
    ap.add_argument("hf")
    ap.add_argument("--video-id", default="aroll")
    ap.add_argument("--audio-id")
    ap.add_argument("--out")
    ap.add_argument("--max-drift", type=float, default=2.0)
    ap.add_argument("--step", type=float, default=2.0)
    ap.add_argument("--win", type=float, default=3.0)
    ap.add_argument("--min-conf", type=float, default=0.5)
    A = ap.parse_args()
    hf = os.path.abspath(A.hf)
    if not os.path.isfile(os.path.join(hf, "index.html")) or not os.path.isfile(A.render):
        sys.exit(f"need <render.mp4> and <hf-dir>/index.html (got {A.render}, {hf})")
    out = os.path.abspath(A.out or os.path.join(hf, "..", "qa", "sync"))
    os.makedirs(out, exist_ok=True)
    media = parse_media(os.path.join(hf, "index.html"))
    ids = A.video_id.split(",")
    segs = [m for m in media if m["tag"] == "video" and m["id"] in ids]
    if not segs:
        sys.exit(f"no <video id={A.video_id}> with data-start in index.html (have: {[m['id'] for m in media if m['tag'] == 'video']})")
    auds = [m for m in media if m["tag"] == "audio"]
    if not auds:
        sys.exit("no <audio> in index.html")
    aud = pick_audio(auds, A.audio_id)
    info = probe(A.render)
    H = SIDE if info["h"] >= info["w"] else int(round(SIDE * info["h"] / info["w"] / 2) * 2)
    W = int(round(SIDE * info["w"] / info["h"] / 2) * 2) if info["h"] >= info["w"] else SIDE
    print(f"render {os.path.basename(A.render)} {info['w']}x{info['h']} {info['fps']:g}fps {info['dur']:.2f}s | a-roll {[(s['id'], s['start'], s['dur'], s['ms'], s['rate']) for s in segs]} | voice {aud['id']} {aud['src']}")

    frames = gray_frames(A.render, W, H, info["fps"])
    cuts = detect_cuts(frames)
    sheets = cut_sheets(A.render, cuts, info, out)
    print(f"cuts: {len(cuts)} picture changes ({sum(1 for c in cuts if c[2])} flash?) -> {len(sheets)} sheet(s) in {out}")

    rows = picture_lags(frames, {**info, "w": W, "h": H}, segs, A.win, A.step, hf)
    al = audio_lags(A.render, info, aud, [(r["k0"], r["k1"]) for r in rows], hf)
    for r in rows:
        r["aud_lag"], r["aud_conf"], r["aud_margin"] = (round(al[(r["k0"], r["k1"])][0], 2), round(al[(r["k0"], r["k1"])][1], 3), round(al[(r["k0"], r["k1"])][2], 3))
        r["confident"] = bool(r["pic_conf"] >= A.min_conf and r["pic_margin"] >= 0.1 and r["aud_conf"] >= 0.6)
        r["error"] = round(r["pic_lag"] - r["aud_lag"], 2)
        r["status"] = ("ok" if abs(r["error"]) <= A.max_drift + SLACK else "DRIFT") if r["confident"] else "inconclusive"
    v, code, frac = verdict(rows, A.max_drift, A.min_conf)
    cf = [r for r in rows if r["confident"]]
    med = lambda k: round(float(np.median([r[k] for r in cf])), 2) if cf else None  # noqa: E731
    worst = max(cf, key=lambda r: abs(r["error"]))["error"] if cf else None
    summ = {"verdict": v, "windows": len(rows), "confident": len(cf), "confident_frac": round(frac, 2), "median_pic_lag": med("pic_lag"),
            "median_aud_lag": med("aud_lag"), "median_error": med("error"), "worst_error": worst, "max_drift": A.max_drift}
    json.dump({"render": os.path.abspath(A.render), "hf": hf, "summary": summ, "cuts": [c for s in sheets for c in s["cuts"]],
               "sheets": [s["path"] for s in sheets], "windows": rows, "aroll": segs, "audio": aud}, open(os.path.join(out, "report.json"), "w"), indent=1, default=lambda o: o.item() if hasattr(o, "item") else str(o))
    md = [f"# Sync QA: {os.path.basename(A.render)}", "", f"**{v}**  windows {len(rows)}, confident {len(cf)} ({frac:.0%}), median picture lag {summ['median_pic_lag']} f, "
          f"median audio lag {summ['median_aud_lag']} f, median error {summ['median_error']} f, worst {worst} f (limit +-{A.max_drift} f; + = picture late)", "",
          f"Cut sheets ({len(cuts)} cuts): " + ", ".join(os.path.basename(s["path"]) for s in sheets), "",
          "| render t | a-roll t | pic lag | pic conf | margin | audio lag | audio conf | error (f) | status |", "|---|---|---|---|---|---|---|---|---|"]
    md += [f"| {r['t']:.2f} | {r['media_t']:.2f} | {r['pic_lag']:+.2f} | {r['pic_conf']:.2f} | {r['pic_margin']:.2f} | {r['aud_lag']:+.2f} | {r['aud_conf']:.2f} | {r['error']:+.2f} | {r['status']} |" for r in rows]
    fl = [c for s in sheets for c in s["cuts"] if c["flash"]]
    if fl:
        md += ["", "Possible flash frames (one frame between two picture changes): " + ", ".join(f"f{c['frame']} ({c['time']}s)" for c in fl)]
    open(os.path.join(out, "report.md"), "w").write("\n".join(md) + "\n")
    print(f"sync: {v}  {len(cf)}/{len(rows)} confident  picture lag {summ['median_pic_lag']} f  audio lag {summ['median_aud_lag']} f  "
          f"error median {summ['median_error']} f  worst {worst} f  (limit +-{A.max_drift})")
    print(f"report: {os.path.join(out, 'report.md')}")
    sys.exit(code)


if __name__ == "__main__":
    main()
