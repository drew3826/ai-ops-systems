#!/usr/bin/env python3
"""First-pass take selection for a raw talking-head clip, from its Scribe transcript.

    take_plan.py <scribe.json> [--out plan.json] [--script script.txt]

Splits the raw transcript into segments (pause >= 0.35 s, sentence end, or a cut-off "--"/"..."), asks Jev
(task take_segment) whether each is part of the final read or a restart / superseded take / aside, then
screens filler candidates inside kept segments (regex finds um/uh/like/so/I mean/repeats, Jev task
filler_cut decides in context).

Word indices count only Scribe entries with type == "word" (the same index the downstream cut scripts use).
Prints a table and writes plan.json:
  takes   [{"w": [a, b]}, ...]  kept runs, inclusive - paste into ads.json "takes"
  drop    "a-b,c-d"             the complement - pass to the cut script as its drop list
  review  segments and fillers Jev was unsure about: the main session decides these by reading them

Calibrated 2026-10-21 on 12 past ads: keep/cut right 99% of the time when confidence >= 0.7 (81% of
segments); fillers 96% at yes >= 0.7 / no <= 0.3. Opus still confirms the plan; it reads only the
review items instead of the whole word table.
"""
import argparse, json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from jev import run_many  # noqa: E402

FILL1 = {"um", "uh", "erm", "er", "uhm", "hmm", "like", "so", "sorry"}
FILL2 = {("i", "mean"), ("you", "know")}


def norm(t):
    return re.sub(r"[^\w'$]", "", t.lower())


def segment(words, pause=0.35):
    segs, cur = [], []
    for k, w in enumerate(words):
        if cur:
            prev = words[k - 1]["text"]
            brk = w["start"] - words[k - 1]["end"] >= pause
            brk |= bool(re.search(r"[.?!]$", prev)) and not prev.endswith("...")
            brk |= bool(re.search(r"(--|\.\.\.|…)$", prev))
            if brk:
                segs.append(cur); cur = []
        cur.append(k)
    if cur:
        segs.append(cur)
    return segs


def filler_candidates(words, idx):
    nt = [norm(words[k]["text"]) for k in idx]
    out = []
    for j, k in enumerate(idx):
        if nt[j] in FILL1:
            out.append([k])
        if j + 1 < len(idx) and (nt[j], nt[j + 1]) in FILL2:
            out.append([k, idx[j + 1]])
        if j + 1 < len(idx) and nt[j] and nt[j] == nt[j + 1]:
            out.append([k])                                   # "very, very" / "the the": first copy
        if j + 3 < len(idx) and nt[j:j + 2] == nt[j + 2:j + 4] and all(nt[j:j + 2]):
            out.append([k, idx[j + 1]])                       # "your email, your email"
        if re.search(r"(--|-)$", words[k]["text"]) and len(nt[j]) <= 4:
            out.append([k])                                   # cut-off fragment "pub--"
    seen, uniq = set(), []
    for c in out:
        if tuple(c) not in seen:
            seen.add(tuple(c)); uniq.append(c)
    return uniq


def similar(a, b, at=0.6):
    """A later segment repeats this one (same line re-read). Exact text work stays in code, not Jev."""
    from difflib import SequenceMatcher
    a, b = norm(a.replace(" ", "_")).split("_"), norm(b.replace(" ", "_")).split("_")
    return SequenceMatcher(None, a, b).ratio() >= at or (len(a) >= 3 and " ".join(a[:3]) == " ".join(b[:3]))


def window(words, cand, n=3):
    a, b = cand[0], cand[-1]
    before = " ".join(w["text"] for w in words[max(0, a - n):a])
    after = " ".join(w["text"] for w in words[b + 1:b + 1 + n])
    return f"{before} [[{' '.join(words[k]['text'] for k in cand)}]] {after}".strip()


def runs(idx):
    out = []
    for k in sorted(idx):
        if out and k == out[-1][1] + 1:
            out[-1][1] = k
        else:
            out.append([k, k])
    return out


def main():
    p = argparse.ArgumentParser()
    p.add_argument("scribe"); p.add_argument("--out"); p.add_argument("--script")
    a = p.parse_args()
    words = [w for w in json.loads(Path(a.scribe).read_text())["words"] if w.get("type") == "word"]
    segs = segment(words)
    seg_text = {f"s{i:03d}": " ".join(words[k]["text"] for k in s) for i, s in enumerate(segs)}
    base = {"segments": seg_text}
    if a.script:
        base["script"] = Path(a.script).read_text()[:6000]
    res = run_many("take_segment", [{"id": f"s{i:03d}", "state": {**base, "target": f"s{i:03d}"}} for i in range(len(segs))])

    keep, review, rows = set(), [], []
    for i, (s, r) in enumerate(zip(segs, res)):
        sid = f"s{i:03d}"
        if "error" in r:
            review.append({"segment": sid, "words": [s[0], s[-1]], "text": seg_text[sid], "why": r["error"][:100]})
            keep.update(s); rows.append((sid, s, "ERROR", 0)); continue
        d = dict(r["decisions"]["status"])
        later = [seg_text[f"s{j:03d}"] for j in range(i + 1, len(segs))]
        repeated = any(similar(seg_text[sid], t) for t in later)          # exact text check stays in code
        if repeated and d["value"] in ("keeper", "superseded"):
            # a later take of the same line exists, so this one goes; only argue if Jev was sure it's the keeper
            d = {"value": "superseded", "confidence": 1.0,
                 "status": "review" if d["value"] == "keeper" and d["confidence"] >= 0.7 else "act"}
        elif not repeated and d["value"] == "superseded":
            d = {"value": "keeper", "status": "review", "confidence": 0.0}  # nothing later repeats it
        if d["value"] == "keeper":
            keep.update(s)
        if d["status"] == "review":
            review.append({"segment": sid, "words": [s[0], s[-1]], "text": seg_text[sid],
                           "jev": d["value"], "confidence": round(d["confidence"], 2)})
        rows.append((sid, s, d["value"], d["confidence"]))

    cands = [c for s in segs if s[0] in keep for c in filler_candidates(words, s)]
    fres = run_many("filler_cut", [{"id": f"f{c[0]}", "state": {"window": window(words, c)}} for c in cands])
    cut, fillers = set(), []
    for c, r in zip(cands, fres):
        if "error" in r:
            continue
        d = r["decisions"]["cut"]
        item = {"words": [c[0], c[-1]], "window": window(words, c), "p_cut": round(d["value"], 2)}
        if d["status"] == "yes":
            cut.update(c); fillers.append({**item, "action": "cut"})
        elif d["status"] == "review":
            review.append({**item, "jev": "filler?"}); fillers.append({**item, "action": "review"})
    kept = keep - cut
    takes = [{"w": r} for r in runs(kept)]
    drop = ",".join(f"{x}-{y}" for x, y in runs(set(range(len(words))) - kept))

    for sid, s, v, c in rows:
        mark = "keep" if v == "keeper" else "CUT "
        print(f"{sid} [{s[0]:>4}-{s[-1]:<4}] {mark} {v:11} {c:.2f}  {seg_text[sid][:90]}")
    print(f"\n{len(kept)}/{len(words)} words kept in {len(takes)} runs; {len(cut)} filler words cut; "
          f"{len(review)} items for review")
    for x in review:
        print("  REVIEW", json.dumps(x, ensure_ascii=False)[:200])
    plan = {"source": str(a.scribe), "takes": takes, "drop": drop, "fillers": fillers, "review": review,
            "segments": [{"id": sid, "words": [s[0], s[-1]], "jev": v, "confidence": round(c, 2), "text": seg_text[sid]}
                         for sid, s, v, c in rows]}
    if a.out:
        Path(a.out).write_text(json.dumps(plan, indent=1, ensure_ascii=False))
        print(f"\nplan -> {a.out}")


if __name__ == "__main__":
    main()
