#!/usr/bin/env python3
"""Compress the analysed ads for the web page and split them into publish batches.

usage: prep_reel.py <client_dir>
Writes reel/v/<ref>.mp4 (480p, first 180s), reel/t/<ref>.jpg, and reel/batches.json:
{"batches": [{hub path: path relative to MP/}, ...]}. Batch 0 carries the client page and every thumbnail.
Publish each batch to the Client Briefs hub (root MP/, file_path hub/index.html), one publish per batch (each ≤ 55 MB).
"""
import json, os, subprocess, sys, pathlib

FF = os.environ.get("FFMPEG", "ffmpeg")


def main():
    c = pathlib.Path(sys.argv[1])
    reel = c / "reel"
    (reel / "v").mkdir(parents=True, exist_ok=True)
    (reel / "t").mkdir(exist_ok=True)
    refs = [b["ref"] for b in json.loads((c / "breakdowns.json").read_text())]
    for r in refs:
        v, t = reel / "v" / f"{r}.mp4", reel / "t" / f"{r}.jpg"
        if not v.exists():
            subprocess.run([FF, "-y", "-v", "error", "-i", str(c / "media" / f"{r}.mp4"), "-t", "150", "-vf",
                            "scale='if(gt(iw,ih),-2,480)':'if(gt(iw,ih),480,-2)'", "-c:v", "libx264", "-crf", "32",
                            "-preset", "veryfast", "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart", str(v)], check=True)
        if not t.exists():
            subprocess.run([FF, "-y", "-v", "error", "-i", str(c / "media" / f"{r}.jpg"), "-vf", "scale=320:-2",
                            "-q:v", "5", str(t)], check=True)
    s_ = c.resolve().name  # client slug = folder name; hub paths are <slug>/...
    batches, cur, size = [], {f"{s_}/index.html": f"{s_}/reel/index.html",
                              **{f"{s_}/t/{r}.jpg": f"{s_}/reel/t/{r}.jpg" for r in refs}}, 0
    for r in sorted(refs, key=lambda r: os.path.getsize(reel / "v" / f"{r}.mp4")):
        s = os.path.getsize(reel / "v" / f"{r}.mp4")
        if size + s > 55e6:
            batches.append(cur)
            cur, size = {}, 0
        cur[f"{s_}/v/{r}.mp4"] = f"{s_}/reel/v/{r}.mp4"
        size += s
    batches.append(cur)
    (reel / "batches.json").write_text(json.dumps({"batches": batches}, indent=1))
    print(len(refs), "videos,", len(batches), "publish batches")


if __name__ == "__main__":
    main()
