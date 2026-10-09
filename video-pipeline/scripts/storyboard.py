#!/usr/bin/env python3
"""Storyboard: the composition, beat by beat, as a page the client/Drew reviews BEFORE anything renders.

Generic port of reel-kit's pipeline/storyboard.py. It needs nothing from a kit's build: only an `hf/` folder holding a
HyperFrames composition (index.html) and a beats.json that you (the editor) write from the plan.

Run:    python3 storyboard.py <hf-dir> <beats.json> [--out DIR] [--version N] [--title "..."]
        default --out is <hf-dir>/../storyboard/  (index.html, frames/*.jpg, files.json)

beats.json:
  {"title": "Client - Ad 3", "needs": ["p06: Screen recording of the dashboard", ...],
   "beats": [{"id": "p01", "start": 0.0, "end": 2.4, "line": "spoken words", "visual": "what's on screen / what moves",
              "piece": "fx/word-stamp" (optional), "sound": "..." (optional), "generated": "AI still of ..." (optional)}]}
  needs      = assets only the client has ("p06: ..." links to that beat); empty/missing -> "Nothing needed from you".
  generated  = tags the beat with a visible "AI-generated" badge so it can be cut.

What it does: ONE `hyperframes snapshot` call for every beat (2 frames each: ~start+0.15 and the midpoint, clamped inside the
beat), straight from the composition before any render; frames are downscaled to 540px-wide JPEGs in <out>/frames/.
Frames are only as real as the composition's media: a broken symlink in hf/assets (e.g. aroll.mp4) shows black video
in the snapshot. The script warns about missing media it can see in index.html.

Publish (always as a claude.ai Artifact, no local server): Artifact tool, file_path=<out>/index.html, files = every path
listed in <out>/files.json (each maps to itself, relative to <out>; pass root=<out>), capabilities
{"comments": {"composer_only": true}}. Each beat panel has id="<beat id>" + data-beat so comments pin to a beat.
Re-run with --version N+1 after changes and republish to the same url.
"""
import argparse
import html
import json
import os
import re
import shutil
import subprocess
import sys

HF = ["npx", "--yes", "hyperframes@0.8.68"]
FRAME_W = 540


def tc(t):
    return f"{int(t // 60)}:{t % 60:04.1f}"


def comp_duration(src):
    m = re.search(r"<[^>]*data-composition-id[^>]*>", src)
    d = re.search(r'data-duration="([\d.]+)"', m.group(0)) if m else None
    return float(d.group(1)) if d else None


def missing_media(hf):
    """media referenced by index.html / compositions/*.html that doesn't exist (a dangling symlink counts) -> black frames"""
    cdir = os.path.join(hf, "compositions")
    pages = [os.path.join(hf, "index.html")] + [os.path.join(cdir, f) for f in sorted(os.listdir(cdir)) if f.endswith(".html")] if os.path.isdir(cdir) \
        else [os.path.join(hf, "index.html")]
    bad = set()
    for p in pages:
        for ref in re.findall(r'\bsrc="([^"#?]+)"', open(p, encoding="utf-8", errors="ignore").read()):
            if re.match(r"(https?:|data:|//)", ref):
                continue
            if not os.path.exists(os.path.normpath(os.path.join(hf, ref))):
                bad.add(ref)
    return sorted(bad)


def frame_times(b, top):
    a, e = b["start"], b["end"]
    hi = min(e - 0.05, (top - 0.05) if top else e)
    lo = min(a + 0.02, hi)
    ts = sorted({round(min(max(t, lo), hi), 3) for t in (a + 0.15, (a + e) / 2)})
    return [t for i, t in enumerate(ts) if i == 0 or t - ts[i - 1] >= 0.1] or ts[:1]


def snapshot(hf, times, out):
    """real frames from the composition, one call; returns ({time: relative jpg path}, (w, h), warnings)"""
    tmp = os.path.join(out, ".snap")
    shutil.rmtree(tmp, ignore_errors=True)
    r = subprocess.run(HF + ["snapshot", hf, "--at", ",".join(f"{t:.3f}" for t in times), "--no-end", "--describe", "false", "-o", tmp],
                       capture_output=True, text=True)
    warns = sorted({re.sub(r"\s+at [\d.]+s", "", l.strip()) for l in (r.stdout + r.stderr).splitlines() if "⚠" in l})
    snaps = sorted((f for f in os.listdir(tmp) if re.match(r"frame-\d+", f)), key=lambda f: int(re.search(r"frame-(\d+)", f).group(1))) if os.path.isdir(tmp) else []
    if r.returncode or len(snaps) != len(times):
        sys.stderr.write((r.stdout + r.stderr)[-1500:])
        sys.exit(f"snapshot failed: {len(snaps)} frames for {len(times)} times")
    fdir = os.path.join(out, "frames")
    shutil.rmtree(fdir, ignore_errors=True)
    os.makedirs(fdir)
    got = {}
    for k, (t, f) in enumerate(zip(times, snaps)):
        name = f"f{k:03d}.jpg"
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", os.path.join(tmp, f), "-vf", f"scale={FRAME_W}:-2:flags=lanczos", "-q:v", "4",
                        os.path.join(fdir, name)], check=True)
        got[t] = f"frames/{name}"
    head = open(os.path.join(tmp, snaps[0]), "rb").read(24)           # PNG IHDR: width, height
    size = (int.from_bytes(head[16:20], "big"), int.from_bytes(head[20:24], "big"))
    shutil.rmtree(tmp, ignore_errors=True)
    return got, (FRAME_W, round(FRAME_W * size[1] / size[0] / 2) * 2), warns


CSS = """
:root { --paper:#f6f4ef; --sheet:#fff; --ink:#1d1b18; --muted:#6c675f; --hair:#dcd7cc; --accent:#b4410a; --ai:#6a3fd0; --ai-bg:#efe9fd; --focus:#b4410a;
        --font:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif; --mono:ui-monospace,"SF Mono",Menlo,monospace; }
@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --paper:#151412; --sheet:#1e1c19; --ink:#efebe3; --muted:#a39d92; --hair:#3a362f;
        --accent:#ff9a5c; --ai:#c4b0ff; --ai-bg:#2c2545; --focus:#ff9a5c; color-scheme:dark; } }
:root[data-theme="dark"] { --paper:#151412; --sheet:#1e1c19; --ink:#efebe3; --muted:#a39d92; --hair:#3a362f; --accent:#ff9a5c; --ai:#c4b0ff; --ai-bg:#2c2545; --focus:#ff9a5c; color-scheme:dark; }
* { box-sizing:border-box; }
html { scroll-behavior:smooth; }
body { margin:0; background:var(--paper); color:var(--ink); font:400 15px/1.55 var(--font); padding:28px 16px 64px; }
.wrap { max-width:1000px; margin:0 auto; display:grid; grid-template-columns:minmax(0,1fr); gap:24px; }
.eyebrow { font:500 12px/1.3 var(--mono); letter-spacing:.12em; text-transform:uppercase; color:var(--muted); }
h1 { margin:8px 0 0; font-size:clamp(28px,6vw,44px); line-height:1.08; letter-spacing:-.02em; text-wrap:balance; overflow-wrap:anywhere; }
.how { margin:10px 0 0; max-width:62ch; color:var(--muted); }
.needs { border:1px solid var(--accent); border-radius:8px; padding:14px 16px; display:grid; gap:8px; background:var(--sheet); }
.needs.none { border-color:var(--hair); }
.needs h2 { margin:0; font:600 12px/1 var(--mono); letter-spacing:.12em; text-transform:uppercase; color:var(--accent); }
.needs.none h2 { color:var(--muted); }
.needs ol { margin:0; padding-left:20px; display:grid; gap:6px; }
.needs p { margin:0; color:var(--muted); }
.needs a { color:var(--ink); font:600 12px/1 var(--mono); text-decoration:none; border-bottom:1px solid var(--hair); }
.bar { display:flex; gap:2px; height:26px; }
.seg { display:block; height:100%; min-width:3px; border-radius:2px; background:var(--muted); opacity:.55; outline-offset:2px; }
.seg.ai { background:var(--ai); opacity:1; }
.seg:hover, .seg:focus-visible { opacity:1; outline:2px solid var(--focus); }
.scale { display:flex; justify-content:space-between; font:500 11px/1 var(--mono); color:var(--muted); margin-top:6px; }
.beats { display:grid; gap:14px; }
.beat { display:grid; grid-template-columns:auto minmax(0,1fr); gap:20px; padding:16px; background:var(--sheet); border:1px solid var(--hair); border-radius:8px; scroll-margin-top:16px; }
.beat:target { border-color:var(--accent); }
.frames { display:flex; gap:8px; align-self:start; }
.frame { padding:0; border:0; background:none; cursor:zoom-in; display:grid; gap:5px; text-align:left; color:var(--muted); font:inherit; }
.frame img { display:block; width:var(--fw,150px); max-width:100%; height:auto; border-radius:4px; border:1px solid var(--hair); background:var(--hair); }
.frame span { font:500 11px/1 var(--mono); }
.frame:focus-visible img, .note:focus-visible { outline:2px solid var(--focus); outline-offset:2px; }
.notes { min-width:0; display:grid; gap:10px; align-content:start; }
.meta { display:flex; flex-wrap:wrap; align-items:center; gap:6px 12px; font:500 12px/1.2 var(--mono); color:var(--muted); }
.meta .n { color:var(--ink); font-weight:700; font-size:13px; }
.tag { display:inline-block; font:700 11px/1 var(--font); letter-spacing:.04em; padding:4px 7px; border-radius:4px; background:var(--ai-bg); color:var(--ai); border:1px solid currentColor; }
.line { margin:0; font-size:19px; line-height:1.4; text-wrap:pretty; }
.line.quiet { font-size:15px; color:var(--muted); }
.facts { margin:0; display:grid; grid-template-columns:max-content minmax(0,1fr); gap:5px 14px; font-size:14px; }
.facts dt { font:600 11px/1.9 var(--mono); letter-spacing:.1em; text-transform:uppercase; color:var(--muted); }
.facts dd { margin:0; min-width:0; overflow-wrap:anywhere; }
.facts dd ul { margin:0; padding-left:18px; }
.note { justify-self:start; font:600 13px/1 var(--font); color:var(--ink); background:transparent; border:1px solid var(--hair); border-radius:4px; padding:9px 12px; cursor:pointer; }
.note:hover { border-color:var(--ink); }
.note[hidden] { display:none; }
.foot { margin:0; color:var(--muted); font-size:13.5px; max-width:62ch; }
.lightbox { position:fixed; inset:0; z-index:10; display:grid; place-items:center; align-content:center; gap:10px; padding:24px 16px; background:color-mix(in srgb, var(--paper) 94%, transparent); cursor:zoom-out; }
.lightbox[hidden] { display:none; }
.lightbox img { max-height:calc(100vh - 90px); max-width:100%; border-radius:4px; border:1px solid var(--hair); }
.lightbox p { margin:0; font:500 12px/1 var(--mono); color:var(--muted); }
@media (max-width:720px) { .beat { grid-template-columns:minmax(0,1fr); gap:14px; padding:14px; } .frames { order:2; overflow-x:auto; } .frame img { width:min(var(--fw,150px),34vw); } .line { font-size:17px; } }
@media (prefers-reduced-motion:reduce) { html { scroll-behavior:auto; } }
"""

JS = """
(function () {
  var lb = document.getElementById('lightbox'), cap = document.getElementById('lb-cap'), img = null;
  function close() { lb.hidden = true; if (img) { img.remove(); img = null; } }
  document.addEventListener('click', function (e) {
    var f = e.target.closest('.frame');
    if (f) { var s = f.querySelector('img'); img = document.createElement('img'); img.src = s.src; img.alt = s.alt; lb.insertBefore(img, cap); cap.textContent = f.dataset.cap; lb.hidden = false; return; }
    if (!lb.hidden && e.target.closest('#lightbox')) close();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !lb.hidden) close(); });
  // published as a Claude artifact with the comments capability: each beat gets a "Comment on this beat" button
  var notes = Array.prototype.slice.call(document.querySelectorAll('[data-note]'));
  var use = window.claude && window.claude.use ? window.claude.use('comments') : Promise.resolve(null);
  use.then(function (comments) {
    if (!comments) return;
    notes.forEach(function (b) { b.hidden = false; });
    document.addEventListener('click', function (e) {
      var b = e.target.closest('[data-note]'); if (!b) return;
      comments.openComposer({ element: b.closest('[data-beat]') }).catch(function (err) {
        if (err && (err.code === 'unavailable' || err.code === 'not_granted')) notes.forEach(function (n) { n.hidden = true; });
      });
    });
  }, function () {});
})();
"""


def beat_html(b, imgs, size, fw):
    e = html.escape
    frames = "".join(f'<button class="frame" type="button" data-cap="{e(b["id"])} at {tc(t)}"><img src="{src}" alt="{e(b["id"])} frame at {tc(t)}" '
                     f'loading="lazy" width="{size[0]}" height="{size[1]}"><span>{tc(t)}</span></button>' for t, src in imgs)
    line = f'<p class="line">“{e(b["line"])}”</p>' if b.get("line") else '<p class="line quiet">No words here.</p>'
    vis = b.get("visual") or ""
    vis = "<ul>" + "".join(f"<li>{e(v)}</li>" for v in vis) + "</ul>" if isinstance(vis, list) else e(vis)
    facts = [("On screen", vis), ("Piece", e(b.get("piece", ""))), ("Sound", e(b.get("sound", ""))), ("AI-generated", e(b.get("generated", "")))]
    dl = "".join(f"<dt>{k}</dt><dd>{v}</dd>" for k, v in facts if v)
    ai = '<span class="tag">AI-generated</span>' if b.get("generated") else ""
    return (f'<section class="beat" id="{e(b["id"])}" data-beat="{e(b["id"])}" aria-label="Beat {e(b["id"])}" style="--fw:{fw}px">\n'
            f'  <div class="frames">{frames}</div>\n  <div class="notes">\n'
            f'    <div class="meta"><span class="n">{e(b["id"])}</span><span>{tc(b["start"])}–{tc(b["end"])}</span><span>{b["end"] - b["start"]:.1f}s</span>{ai}</div>\n'
            f'    {line}\n    {"<dl class=facts>" + dl + "</dl>" if dl else ""}\n'
            f'    <button class="note" type="button" data-note hidden>Comment on this beat</button>\n  </div>\n</section>')


def page(title, version, total, beats, needs, body, strip):
    e = html.escape
    ids = {b["id"] for b in beats}

    def need(t):
        m = re.match(r"\s*(\w+)\s*:\s*(.*)", t, re.S)
        return f'<li><a href="#{e(m.group(1))}">{e(m.group(1))}</a> {e(m.group(2))}</li>' if m and m.group(1) in ids else f"<li>{e(t)}</li>"
    box = (f'<aside class="needs"><h2>What I need from you</h2><ol>{"".join(need(t) for t in needs)}</ol></aside>' if needs else
           '<aside class="needs none"><h2>What I need from you</h2><p>Nothing needed from you. Every clip and screenshot in this cut is in hand.</p></aside>')
    gen = sum(1 for b in beats if b.get("generated"))
    eyebrow = f"Storyboard · v{version} · {tc(total)} · {len(beats)} beats" + (f" · {gen} AI-generated" if gen else "")
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{e(title)} Storyboard</title>
<style>{CSS}</style></head>
<body><div class="wrap">
<header><div class="eyebrow">{e(eyebrow)}</div><h1>{e(title)}</h1>
<p class="how">Every frame is a real snapshot of the edit as built, before rendering. <b>Comment on any beat</b> you want changed. Nothing renders until you approve.</p></header>
{box}
<nav aria-label="Beats to scale"><div class="bar">{strip}</div><div class="scale"><span>0:00</span><span>{tc(total)}</span></div></nav>
<main class="beats">
{body}
</main>
<p class="foot">Frames are snapshots, not the final render: motion, sound and exact timing come together in the render. Tap a frame to see it large.</p>
</div>
<div class="lightbox" id="lightbox" hidden data-uncommentable><p id="lb-cap"></p></div>
<script>{JS}</script></body></html>
"""


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("hf")
    ap.add_argument("beats")
    ap.add_argument("--out")
    ap.add_argument("--version", type=int, default=1)
    ap.add_argument("--title")
    a = ap.parse_args()
    hf = os.path.abspath(a.hf)
    if not os.path.exists(os.path.join(hf, "index.html")):
        sys.exit(f"{hf}/index.html not found: pass the kit's hf/ folder")
    spec = json.load(open(a.beats))
    beats = spec["beats"]
    ids = [b["id"] for b in beats]
    if len(set(ids)) != len(ids) or any(b["end"] <= b["start"] for b in beats):
        sys.exit("beats.json: ids must be unique and every beat needs end > start")
    out = os.path.abspath(a.out or os.path.join(hf, "..", "storyboard"))
    os.makedirs(out, exist_ok=True)
    top = comp_duration(open(os.path.join(hf, "index.html"), encoding="utf-8", errors="ignore").read())
    for b in beats:
        if top and b["start"] >= top:
            sys.exit(f"{b['id']} starts at {b['start']}s but the composition is {top}s long")
    miss = missing_media(hf)
    if miss:
        print(f"WARNING: {len(miss)} media file(s) referenced by the composition don't exist (broken symlink?): {', '.join(miss[:6])}"
              f"{' ...' if len(miss) > 6 else ''}\n         video from them will be black in the frames.", file=sys.stderr)
    per = [frame_times(b, top) for b in beats]
    times = sorted({t for ts in per for t in ts})
    got, size, warns = snapshot(hf, times, out)
    for w in warns:
        print(f"snapshot: {w}", file=sys.stderr)
    fw = 150 if size[0] < size[1] else 200 if size[0] == size[1] else 260
    total = top or max(b["end"] for b in beats)
    body = "\n".join(beat_html(b, [(t, got[t]) for t in ts], size, fw) for b, ts in zip(beats, per))
    strip = "".join(f'<a class="seg{" ai" if b.get("generated") else ""}" href="#{html.escape(b["id"])}" style="flex:0 0 calc({100 * (b["end"] - b["start"]) / total:.3f}% - 2px)" '
                    f'title="{html.escape(b["id"])} · {tc(b["start"])}" aria-label="Beat {html.escape(b["id"])}"></a>' for b in beats)
    title = a.title or spec.get("title") or "Storyboard"
    open(os.path.join(out, "index.html"), "w", encoding="utf-8").write(page(title, a.version, total, beats, spec.get("needs") or [], body, strip))
    files = sorted(f"frames/{n}" for n in os.listdir(os.path.join(out, "frames")))
    json.dump(files, open(os.path.join(out, "files.json"), "w"), indent=1)
    print(f"storyboard v{a.version}: {len(beats)} beats, {len(times)} frames ({size[0]}x{size[1]}) -> {out}/index.html (+ {len(files)} files in files.json)")
    for b, ts in zip(beats, per):
        print(f"  {b['id']} {tc(b['start'])}-{tc(b['end'])} {len(ts)} frames{'  [AI-generated]' if b.get('generated') else ''}  {b.get('line', '')[:60]}")
    print("NEEDS FROM YOU:" + ("" if spec.get("needs") else " nothing"))
    for t in spec.get("needs") or []:
        print(f"  {t}")


if __name__ == "__main__":
    main()
