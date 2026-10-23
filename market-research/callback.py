#!/usr/bin/env python3
"""Tell n8n a market-proof step finished, so n8n posts the Slack message.

  callback.py work_order <brief_rec> <research_url|''>   (pass 1 done; empty url = research failed)
  callback.py visual_brief <brief_rec> <page_url>        (pass 2 done)
  callback.py failed <brief_rec> '<reason>'
Reads n8n_callback_url (and private_page_base) from config.json next to this file; see config.example.json.
"""
import json, re, sys, pathlib, urllib.request

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import at  # noqa: E402

cfg = json.loads((pathlib.Path(__file__).parent / "config.json").read_text())
kind, rec, val = sys.argv[1], sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else ""
f = at.get("briefs", rec)["fields"]
cf = at.get("clients", f["Client"][0])["fields"] if f.get("Client") else {}
client = cf.get("Client Name", "")

def web_page(url):
    """Slack gets the client's private web page (<private_page_base>/research-…/client-<slug>.html)
    instead of the Client Briefs hub artifact. Publishes it first and checks it loads; on any
    problem it keeps the artifact link so the message still goes out."""
    m = re.match(r"https://claude\.ai/artifact/[A-Za-z0-9]+#([a-z0-9-]+)$", url or "")
    if not m:
        return url
    try:
        sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "private-pages"))
        import rp
        rp.publish(auto=True)   # respects PAUSED (after unpublish the artifact link is kept)
        page = rp.page_url(m.group(1))
        with urllib.request.urlopen(urllib.request.Request(page, headers={"User-Agent": "sc-verify-bot"}), timeout=60) as r:
            if r.status == 200:
                return page
    except Exception as e:  # noqa: BLE001
        print("web page publish failed, keeping the artifact link:", e, file=sys.stderr)
    return url


if kind in ("work_order", "visual_brief"):
    val = web_page(val)
    if val.startswith(cfg.get("private_page_base", "https://pages.example.test/")) and "claude.ai/artifact" in (f.get("Brief Doc") or ""):
        try:
            at.update("briefs", rec, {"Brief Doc": val})   # Airtable gets the same web page link as Slack
        except Exception as e:  # noqa: BLE001
            print("Brief Doc update failed:", e, file=sys.stderr)
body = {"type": kind, "brief_record_id": rec, "client_record_id": (f.get("Client") or [""])[0], "client_name": client,
        "url": val if kind != "failed" else "", "reason": val if kind == "failed" else "",
        "work_order_posted": bool(f.get("Work Order Posted")), "copy_brief": cf.get("Copy Brief", "")}
if cfg.get("dry_run"):
    (pathlib.Path(__file__).parent / "logs" / "dry_run_callbacks.jsonl").open("a").write(json.dumps(body) + "\n")
    print("DRY RUN: callback logged, not sent:", json.dumps(body))
    sys.exit(0)
r = urllib.request.Request(cfg["n8n_callback_url"], method="POST", data=json.dumps(body).encode(),
                           headers={"Content-Type": "application/json"})
print(urllib.request.urlopen(r, timeout=60).status)
