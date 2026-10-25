"""Shared helpers: treg calls with a daily spend ledger, slugs, paths."""
import json, os, re, subprocess, datetime, threading
T = os.environ.get("TREG_BIN", "treg")   # path to the treg CLI
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TODAY = os.environ.get("LEADS_DATE") or datetime.date.today().isoformat()
RUN = os.path.join(ROOT, "runs", TODAY)
os.makedirs(RUN, exist_ok=True)
LEDGER = os.path.join(RUN, "spend.json")
DAILY_CAP = float(os.environ.get("LEADS_CAP_USD", "5"))
_lock = threading.Lock()

def spent():
    try: return json.load(open(LEDGER))["usd"]
    except Exception: return 0.0

def _add(usd):
    with _lock:
        s = spent() + usd
        json.dump({"usd": round(s, 5)}, open(LEDGER, "w"))

def call(ep, body=None, query=None, cap="0.05"):
    """Call a treg endpoint. Returns result dict ({} on failure). Refuses once the daily cap is hit."""
    if spent() >= DAILY_CAP:
        return {"_err": "daily cap reached"}
    a = [T, "--json", "call", ep, "--header", f"X-Treg-Route-Max-Cost: {cap}"]
    if body is not None: a += ["--method", "POST", "--data", json.dumps(body)]
    for q in (query or []): a += ["--query", q]
    try: r = subprocess.run(a, capture_output=True, text=True, timeout=90)
    except subprocess.TimeoutExpired: return {"_err": "timeout"}
    try: d = json.loads(r.stdout)
    except Exception: return {"_err": (r.stdout or r.stderr)[:300]}
    _add(((d.get("_treg") or {}).get("charged_micro") or 0) / 1e6)
    return d.get("result") or {}

def out(r):
    """Unwrap the common {output: {data: ...}} shapes."""
    o = r.get("output", r) if isinstance(r, dict) else r
    if isinstance(o, dict) and isinstance(o.get("data"), (dict, list)): o = o["data"]
    return o

def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", (s or "").lower()).strip("-")[:60]

def load(p, default):
    try: return json.load(open(p))
    except Exception: return default
