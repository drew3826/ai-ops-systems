#!/usr/bin/env python3
"""Download each selected ad's video + thumbnail, get its transcript, and build a frame contact sheet.

usage: fetch_media.py <client_dir>   (reads <client_dir>/selected.json, writes <client_dir>/media/ and media.json)
"""
import json, re, subprocess, sys, pathlib, urllib.request

import os, shutil
FFMPEG = os.environ.get("FFMPEG", shutil.which("ffmpeg") or "ffmpeg")
FFPROBE = os.environ.get("FFPROBE", shutil.which("ffprobe") or "ffprobe")
TRANSCRIPT = "scrapecreators.x.v1-facebook-adlibrary-ad-transcript"


def ref(r):
    adv = re.sub(r"[^a-z0-9]+", "-", r["page_name"].lower()).strip("-")[:30]
    return f"{adv}_{r['days_live']}d_{r['ad_id']}"


def get(url, path):
    if not path.exists():
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        path.write_bytes(urllib.request.urlopen(req, timeout=120).read())


def main():
    cdir = pathlib.Path(sys.argv[1])
    media = cdir / "media"
    media.mkdir(exist_ok=True)
    rows = json.loads((cdir / "selected.json").read_text())
    for r in rows:
        r["ref"] = ref(r)
        mp4, jpg, sheet, tj = (media / f"{r['ref']}{ext}" for ext in (".mp4", ".jpg", "_sheet.jpg", "_transcript.json"))
        try:
            get(r["video_hd"] or r["video_sd"], mp4)
            if r.get("thumb"):
                get(r["thumb"], jpg)
        except Exception as e:
            print("download fail", r["ref"], e, file=sys.stderr)
            continue
        dur = float(subprocess.run([FFPROBE, "-v", "error", "-show_entries", "format=duration",
                                    "-of", "csv=p=0", str(mp4)], capture_output=True, text=True).stdout or 0)
        r["length_s"] = round(dur)
        if not jpg.exists():
            subprocess.run([FFMPEG, "-y", "-v", "error", "-ss", "1", "-i", str(mp4), "-frames:v", "1", str(jpg)])
        if not sheet.exists():
            # 12 evenly spaced frames, 4x3 grid, timestamps burned in
            fps = 12 / max(dur, 1)
            subprocess.run([FFMPEG, "-y", "-v", "error", "-i", str(mp4), "-vf",
                            f"fps={fps},scale=320:-2,drawtext=text='%{{pts\\:hms}}':x=6:y=6:fontsize=20:fontcolor=yellow:box=1:boxcolor=black@0.6,tile=4x3",
                            "-frames:v", "1", str(sheet)])
        if not tj.exists():
            out = subprocess.run(["treg", "--json", "call", TRANSCRIPT, "--query", f"url={r['library_url']}"],
                                 capture_output=True, text=True).stdout
            tj.write_text(out)
        t = json.loads(tj.read_text()).get("result", {})
        r["transcript"] = t.get("transcript") or t.get("text") or ""
        r["files"] = {"mp4": str(mp4), "thumb": str(jpg), "sheet": str(sheet)}
        print(r["ref"], r["length_s"], "s,", len(r["transcript"]), "chars", file=sys.stderr)
    (cdir / "media.json").write_text(json.dumps(rows, indent=1))


if __name__ == "__main__":
    main()
