#!/usr/bin/env python3
"""Jev (TypeSafe System One) client + task runner. Stdlib only.

Library:
    from jev import run_task, ask
    r = run_task("note_route", "Client: move the logo up a bit")
    r["decisions"]["route"]  -> {"value": "video-fixer", "status": "act", "confidence": 0.93}

CLI:
    jev.py ping
    jev.py ask request.json|-                      raw {"state","questions"} call
    jev.py run TASK --state "text"                 one item
    jev.py run TASK --state-file f.txt|f.json
    jev.py run TASK --jsonl items.jsonl --out results.jsonl [--workers 8]
        items: {"id": ..., "state": ...} per line
    jev.py tasks                                   list tasks

Task files live in tasks/<name>.json:
    {"description": ..., "model": "jev-1.13.0",
     "questions": {qid: {type, instructions, criteria}},
     "thresholds": {qid: {"min_confidence": 0.7} | {"yes": 0.8, "no": 0.2}}}

Decision status per question:
    choice/score: "act" if confidence >= min_confidence else "review"
    noul:         "yes" if p >= yes, "no" if p <= no, else "review"
An item needs_review if any thresholded question is "review".

Key: TYPESAFE_API_KEY environment variable only. Every call is logged
to logs/YYYY-MM.jsonl (state preview + hash, answers, usage).
"""
import argparse, hashlib, json, os, random, sys, time, urllib.error, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

HERE = Path(__file__).resolve().parent
TASKS = HERE / "tasks"
LOGS = HERE / "logs"
ENDPOINT = "https://api.typesafe.ai/v1/systemone"
DEFAULT_MODEL = "jev-1.13.0"  # pinned: thresholds are tuned against this version
RETRY_CODES = {408, 429, 500, 502, 503, 504, 529}


class JevError(RuntimeError):
    pass


def api_key():
    key = os.environ.get("TYPESAFE_API_KEY")
    if key:
        return key
    raise JevError("TYPESAFE_API_KEY not set (export it in your shell; see .env.example)")


def ask(state, questions, model=DEFAULT_MODEL, budget=30.0):
    """One System One call with retry/backoff on 408/429/5xx (honours Retry-After)."""
    body = json.dumps({"model": model, "state": state, "questions": questions}).encode()
    headers = {"Authorization": f"Bearer {api_key()}", "Content-Type": "application/json"}
    start, delay = time.monotonic(), 0.5
    while True:
        req = urllib.request.Request(ENDPOINT, data=body, method="POST", headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=15) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            detail = e.read().decode(errors="replace")[:500]
            if e.code not in RETRY_CODES:
                raise JevError(f"HTTP {e.code}: {detail}")
            wait = float(e.headers.get("retry-after") or delay)
        except (urllib.error.URLError, TimeoutError) as e:
            detail, wait = str(e), delay
        if time.monotonic() - start + wait > budget:
            raise JevError(f"gave up after retries: {detail}")
        time.sleep(wait + random.uniform(0, 0.25))
        delay = min(delay * 2, 5.0)


def load_task(name):
    p = TASKS / f"{name}.json"
    if not p.exists():
        raise JevError(f"no task {name} (have: {', '.join(list_tasks())})")
    return json.loads(p.read_text())


def list_tasks():
    return sorted(p.stem for p in TASKS.glob("*.json"))


def shuffled(questions, seed):
    """Reorder choice options (for checking first-option bias during calibration)."""
    rng, out = random.Random(seed), {}
    for qid, q in questions.items():
        q = dict(q)
        if q.get("type") == "choice":
            items = list(q["criteria"].items())
            rng.shuffle(items)
            q["criteria"] = dict(items)
        out[qid] = q
    return out


def decide(answers, thresholds):
    out, review = {}, False
    for qid, a in answers.items():
        t = thresholds.get(qid, {})
        if a["type"] == "noul":
            p = a["noul"]
            yes, no = t.get("yes", 0.5), t.get("no", 0.5)
            status = "yes" if p >= yes else "no" if p <= no else "review"
            d = {"value": p, "status": status}
        else:
            conf = a.get("confidence") or 0.0
            value = a["choice"] if a["type"] == "choice" else a["score"]
            status = "act" if conf >= t.get("min_confidence", 0.0) else "review"
            d = {"value": value, "status": status, "confidence": conf}
            if a["type"] == "score":
                d["level"] = max(a["probabilities"], key=a["probabilities"].get)
        review |= status == "review" and qid in thresholds
        out[qid] = d
    return out, review


def _log(task, item_id, state, res):
    LOGS.mkdir(exist_ok=True)
    s = state if isinstance(state, str) else json.dumps(state, ensure_ascii=False)
    rec = {"ts": datetime.now(timezone.utc).isoformat(timespec="seconds"), "task": task,
           "id": item_id, "model": res.get("model"), "state_sha": hashlib.sha1(s.encode()).hexdigest()[:12],
           "state_preview": s[:200], "answers": res.get("answers"), "usage": res.get("usage")}
    with open(LOGS / f"{datetime.now():%Y-%m}.jsonl", "a") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")


def run_task(name, state, item_id=None, seed=None, log=True, options=None):
    """options: {option_id: description} for a task with "dynamic_choice" (options differ per item,
    e.g. the people a search returned). A "none" option is added from the task's none_option."""
    task = load_task(name)
    if isinstance(state, dict) and task.get("state_fields"):  # send only what matters (Jev degrades on noise)
        state = {k: state[k] for k in task["state_fields"] if state.get(k) not in (None, "")}
    questions = dict(task["questions"])
    dyn = task.get("dynamic_choice")
    if dyn:
        if not options:
            raise JevError(f"task {name} needs options=")
        crit = dict(options)
        if dyn.get("none_option"):
            crit["none"] = dyn["none_option"]
        questions[dyn["id"]] = {"type": "choice", "instructions": dyn["instructions"], "criteria": crit}
    qs = shuffled(questions, seed) if seed is not None else questions
    res = ask(state, qs, task.get("model", DEFAULT_MODEL))
    if log:
        _log(name, item_id, state, res)
    decisions, review = decide(res["answers"], task.get("thresholds", {}))
    return {"id": item_id, "decisions": decisions, "needs_review": review,
            "answers": res["answers"], "usage": res.get("usage")}


def run_many(name, items, workers=8, seed=None):
    """items: iterable of {"id", "state"}; returns results in input order. Errors are kept per item."""
    def one(it):
        try:
            return run_task(name, it["state"], it.get("id"), seed, options=it.get("options"))
        except JevError as e:
            return {"id": it.get("id"), "error": str(e), "needs_review": True}
    with ThreadPoolExecutor(max_workers=workers) as ex:
        return list(ex.map(one, list(items)))


PING = {"state": "Client note: the caption on 0:04 says 'there' but she says 'their'.",
        "questions": {"route": {"type": "choice", "instructions": "Which worker should handle this note",
                                "criteria": {"fixer": "Small targeted fix: caption word, retime, asset swap",
                                             "builder": "New graphics, redesign, or creative change"}}}}


def main():
    p = argparse.ArgumentParser(description="Jev client")
    sub = p.add_subparsers(dest="cmd", required=True)
    sub.add_parser("ping")
    sub.add_parser("tasks")
    a = sub.add_parser("ask"); a.add_argument("request")
    r = sub.add_parser("run"); r.add_argument("task")
    r.add_argument("--state"); r.add_argument("--state-file"); r.add_argument("--jsonl")
    r.add_argument("--out"); r.add_argument("--workers", type=int, default=8)
    r.add_argument("--id")
    args = p.parse_args()

    try:
        if args.cmd == "ping":
            print(json.dumps(ask(PING["state"], PING["questions"]), indent=2))
        elif args.cmd == "tasks":
            for n in list_tasks():
                print(f"{n:24} {load_task(n).get('description', '')}")
        elif args.cmd == "ask":
            req = json.load(sys.stdin) if args.request == "-" else json.loads(Path(args.request).read_text())
            print(json.dumps(ask(req["state"], req["questions"], req.get("model", DEFAULT_MODEL)), indent=2))
        elif args.jsonl:
            items = [json.loads(l) for l in Path(args.jsonl).read_text().splitlines() if l.strip()]
            results = run_many(args.task, items, args.workers)
            lines = "\n".join(json.dumps(x, ensure_ascii=False) for x in results) + "\n"
            Path(args.out).write_text(lines) if args.out else sys.stdout.write(lines)
            n_rev = sum(x["needs_review"] for x in results)
            print(f"{len(results)} items, {n_rev} need review", file=sys.stderr)
        else:
            if args.state_file:
                txt = Path(args.state_file).read_text()
                state = json.loads(txt) if args.state_file.endswith(".json") else txt
            elif args.state is not None:
                state = args.state
            else:
                state = sys.stdin.read()
            res = run_task(args.task, state, args.id)
            print(json.dumps({k: res[k] for k in ("decisions", "needs_review", "usage")}, indent=2))
            sys.exit(2 if res["needs_review"] else 0)
    except JevError as e:
        sys.exit(f"jev: {e}")


if __name__ == "__main__":
    main()
