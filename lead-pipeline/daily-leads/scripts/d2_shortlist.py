"""Step 2: merge Jev triage into hits, drop noise, rank, write shortlist.md (compact) for Claude to pick from."""
import json, os, re
from lib import RUN

def pay(s):
    """Rough top-of-range annual pay in $K from a salary string ('' if unknown)."""
    nums = [float(n.replace(",", "")) for n in re.findall(r"\d[\d,]*\.?\d*", s or "")]
    if not nums: return None
    top = max(nums)
    if "k" in (s or "").lower() and top < 1000: top *= 1000
    if "hour" in (s or "").lower() or top < 300: top *= 2080
    return top / 1000

hits = {json.loads(l)["id"]: json.loads(l) for l in open(os.path.join(RUN, "hits.jsonl"))}
rows = []
for l in open(os.path.join(RUN, "triage.jsonl")):
    t = json.loads(l); a = t["answers"]; h = hits[t["id"]]["raw"]
    tgt = a["target"]["noul"]; pk = a["post_kind"]["choice"]; lk = a["lead_kind"]["choice"]
    if tgt <= 0.2: continue
    if pk in ("job_seeker", "commentary") and a["post_kind"]["confidence"] >= 0.6 and lk != "pain_signal": continue
    k = pay(h.get("salary"))
    if k is not None and k < 140: continue          # clearly under the floor
    score = tgt + (0.12 if lk == "pain_signal" else 0) + (0.15 if k and k >= 180 else 0) + (0.1 if pk == "hiring_manager" else 0) - (0.15 if pk == "recruiter" else 0)
    rows.append({**h, "score": round(score, 2), "target": tgt, "lead_kind": lk, "post_kind": pk, "pay_k": k})
rows.sort(key=lambda r: -r["score"])
json.dump(rows, open(os.path.join(RUN, "shortlist.json"), "w"), indent=1)
with open(os.path.join(RUN, "shortlist.md"), "w") as f:
    for r in rows[:120]:
        txt = re.sub(r"\s+", " ", r["text"])[:350]
        who = r["author"] and f'{r["author"]} ({r.get("author_headline","")[:70]})' or r["company"]
        f.write(f'[{r["id"]}] {r["score"]} {r["kind"]}/{r["lead_kind"]}/{r["post_kind"]} | {r["title"][:70]} | {who} | {r.get("salary","")} | {r["location"][:30]}\n'
                f'    {txt}\n    {r["url"][:160]}\n')
print(len(rows), "kept of", len(hits), "→ shortlist.md (top 120)")
