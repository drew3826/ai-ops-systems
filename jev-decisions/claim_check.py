#!/usr/bin/env python3
"""Flag every sentence of an ad script or transcript that Drew should check before it ships (Meta ad policy).

    claim_check.py <script.txt | transcript.json | words.txt> --client "IV ozone therapy clinic" [--out flags.md]

Asks Jev (task claim_screen) about each sentence: income claim, health claim, guarantee, implied viewer
attribute, price/offer/stat. A sentence is flagged when any answer is >= 0.2.
Calibrated 2026-10-21 on 207 sentences from 73 past ads: caught 87 of 92 must-check lines (95%).
It is a safety net ON TOP OF the house claim rules, never a replacement: misses are soft implied
claims ("tenants stay longer", an award). Flags go to Drew; nothing is changed automatically.
Exit code 2 when anything is flagged.
"""
import argparse, json, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from jev import run_many  # noqa: E402

FLAG_AT = 0.2
LABELS = {"income_claim": "income/result claim", "health_claim": "health claim", "guarantee": "guarantee",
          "personal_attribute": "implies viewer attribute", "price_offer_stat": "price/offer/stat"}


def text_of(path):
    p = Path(path)
    raw = p.read_text()
    if p.suffix == ".json":
        d = json.loads(raw)
        if isinstance(d, dict) and "text" in d:
            return d["text"]
        words = d.get("words", d) if isinstance(d, dict) else d
        return " ".join(w.get("text") or w.get("w") or w.get("word") or "" for w in words
                        if isinstance(w, dict) and w.get("type", "word") == "word")
    if p.name.startswith("words") and "\t" in raw:          # words.txt: one word per line with times
        return " ".join(l.split("\t")[-1] for l in raw.splitlines() if l.strip())
    return raw


def sentences(t):
    t = re.sub(r"\s+", " ", t).strip()
    return [s.strip() for s in re.split(r"(?<=[.?!])\s+(?=[A-Z0-9\"'$])", t) if len(s.strip()) > 3]


def main():
    p = argparse.ArgumentParser()
    p.add_argument("file"); p.add_argument("--client", required=True); p.add_argument("--out")
    a = p.parse_args()
    ss = sentences(text_of(a.file))
    res = run_many("claim_screen", [{"id": i, "state": {"sentence": s, "client": a.client, "before": ss[i - 1] if i else ""}}
                                    for i, s in enumerate(ss)])
    flags, errors = [], 0
    for i, (s, r) in enumerate(zip(ss, res)):
        if "error" in r:
            errors += 1; flags.append((i, s, ["(Jev error: check by hand)"])); continue
        why = [f"{LABELS[q]} {r['answers'][q]['noul']:.2f}" for q in LABELS if r["answers"][q]["noul"] >= FLAG_AT]
        if why:
            flags.append((i, s, why))
    out = [f"# Claim check: {Path(a.file).name} ({a.client})",
           f"{len(ss)} sentences, {len(flags)} flagged for Drew" + (f", {errors} Jev errors" if errors else ""),
           "Jev catches ~95% of must-check lines; still apply the house claim rules.", ""]
    out += [f"- **{s}**\n  _{'; '.join(w)}_" for _, s, w in flags]
    report = "\n".join(out) + "\n"
    Path(a.out).write_text(report) if a.out else print(report)
    sys.exit(2 if flags else 0)


if __name__ == "__main__":
    main()
