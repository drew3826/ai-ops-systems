#!/usr/bin/env python3
"""Jev steps every video kit runs (VIDEO-SYSTEM-MAP section 8). Advisory only: prints and writes files, never raises,
never changes ads.json, and a Jev outage never stops a cut.

From a kit's prep.py, right after it loads the ad's cfg:
    jev_steps.prep_check(P, ad, cfg)

  take plan  source/<src>.plan.json from jev/take_plan.py (take_segment + filler_cut) for each raw the ad cuts from,
             made once per raw. Prints how closely ads.json "takes" match it, so Opus confirms the plan's review items
             instead of reading the whole word table.
  claims     ads/<ad>/claims.md from jev/claim_check.py on the kept words. Flags go to Drew; nothing is changed.

CLI (same thing, outside prep):  jev_steps.py <kit dir> <ad> [<ad> ...]
"""
import json
import subprocess
import sys
from pathlib import Path

import os
JEV = Path(os.environ.get("JEV_DIR", "jev"))      # the Jev decision-model folder (see ../jev-decisions); not needed for the gates


def _words(raw):
    return [w for w in json.loads(raw.read_text())["words"] if w.get("type") == "word"]


def take_plan(raw):
    """Write <raw stem>.plan.json next to a Scribe raw.json once (redo if the raw is newer). Returns the plan or None."""
    out = raw.with_name(raw.name.removesuffix(".raw.json").removesuffix(".json") + ".plan.json")
    if not out.exists() or out.stat().st_mtime < raw.stat().st_mtime:
        subprocess.run([sys.executable, str(JEV / "take_plan.py"), str(raw), "--out", str(out)],
                       capture_output=True, text=True, timeout=900)
    return json.loads(out.read_text()) if out.exists() else None


def _kept(takes):
    return {k for t in takes for k in range(t["w"][0], t["w"][1] + 1)} if all("w" in t for t in takes) else None


def _ranges(ks):
    out = []
    for k in ks:
        if out and k == out[-1][1] + 1:
            out[-1][1] = k
        else:
            out.append([k, k])
    return ",".join(f"{a}-{b}" if a != b else str(a) for a, b in out[:8]) + (" ..." if len(out) > 8 else "")


def _client(P):
    for name in ("brand.json", "direction.json"):
        f = P / name
        if f.exists():
            d = json.loads(f.read_text())
            for key in ("client", "name", "brand"):
                if isinstance(d.get(key), str):
                    return d[key]
    return P.name.removesuffix("-shared").replace("-", " ")


def claims(P, ad, text):
    """claim_check.py on the ad's kept words -> ads/<ad>/claims.md (skipped when the text hasn't changed)."""
    d = P / "ads" / ad
    d.mkdir(parents=True, exist_ok=True)
    src, out = d / "claim_text.txt", d / "claims.md"
    if src.exists() and src.read_text() == text and out.exists():
        return out.read_text().count("\n- ")
    src.write_text(text)
    r = subprocess.run([sys.executable, str(JEV / "claim_check.py"), str(src), "--client", _client(P), "--out", str(out)],
                       capture_output=True, text=True, timeout=600)
    if r.returncode not in (0, 2):
        raise RuntimeError(r.stderr.strip()[-200:])
    if r.returncode == 0:
        out.write_text("No lines flagged.\n")
        return 0
    return out.read_text().count("\n- ")


def prep_check(P, ad, cfg):
    P = Path(P)
    try:
        takes = cfg.get("takes") or []
        kept_text = []
        for src in sorted({t.get("src", ad) for t in takes} or {ad}):
            raw = P / "source" / f"{src}.raw.json"
            if not raw.exists():
                continue
            plan = take_plan(raw)
            mine = _kept([t for t in takes if t.get("src", ad) == src])
            if plan and mine is not None:
                jev = _kept(plan["takes"]) or set()
                extra = sorted(mine - jev)                      # words the ad keeps that Jev would cut
                warn = f"  <- Jev would cut words {_ranges(extra)}" if extra else ""
                print(f"  jev take plan {src}: {len(mine & jev)}/{len(mine)} kept words agree, "
                      f"{len(plan['review'])} review items in {src}.plan.json{warn}")
            elif plan:
                print(f"  jev take plan {src}: {len(plan['takes'])} runs, {len(plan['review'])} review items -> "
                      f"paste plan 'takes' into ads.json after confirming the review items")
            if mine:
                w = _words(raw)
                kept_text.append(" ".join(w[k]["text"] for k in sorted(mine) if k < len(w)))
        if kept_text:
            n = claims(P, ad, " ".join(kept_text))
            if n:
                print(f"  jev claims: {n} line(s) for Drew to check -> ads/{ad}/claims.md")
    except Exception as e:  # advisory: never block the cut
        print(f"  jev skipped ({type(e).__name__}: {str(e)[:120]})")


if __name__ == "__main__":
    kit = Path(sys.argv[1]).resolve()
    allcfg = json.loads((kit / "ads.json").read_text())
    for a in sys.argv[2:]:
        print(a)
        prep_check(kit, a, allcfg.get(a, {}) if isinstance(allcfg, dict) else {})
