#!/usr/bin/env python3
"""Backfill the Winning Ads Library for past clients: one headless library-only run (PASS=L) per client, N at a time.
usage: backfill.py <clients_rec> [<clients_rec> ...] [--parallel 3]
       backfill.py --next 10 [--parallel 3]      picks the 10 most recent clients that have no ads in the Winning Ads Library yet
                                                   (skips test clients); add --dry to just print the list
Logs: logs/backfill-<rec>.log. Skips a client whose workdir already has LIBRARY_DONE.txt.
"""
import subprocess, sys, time, pathlib, glob, os
MP = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(MP))
from watch import claude_bin, token  # noqa: E402

args = [a for a in sys.argv[1:] if not a.startswith("--")]
par = int(sys.argv[sys.argv.index("--parallel") + 1]) if "--parallel" in sys.argv else 3
recs = [a for a in args if a.startswith("rec")]
if "--next" in sys.argv:
    import at
    n = int(sys.argv[sys.argv.index("--next") + 1])
    done = {c for r in at.listr("refs", "", ["Clients"]) for c in (r["fields"].get("Clients") or [])}
    cl = sorted(at.listr("clients", "", ["Client Name"]), key=lambda r: r["createdTime"], reverse=True)
    picks = [r for r in cl if r["id"] not in done and "test" not in (r["fields"].get("Client Name") or "").lower()][:n]
    for r in picks:
        print("next:", r["createdTime"][:10], r["id"], r["fields"].get("Client Name"), flush=True)
    recs += [r["id"] for r in picks]
    if "--dry" in sys.argv:
        sys.exit(0)
env = dict(os.environ, CLAUDE_CODE_OAUTH_TOKEN=token(), CLAUDE_CODE_ENTRYPOINT="claude-desktop",
           PATH=f"{pathlib.Path.home()}/.local/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin")
queue, running = list(recs), {}
while queue or running:
    for rec, p in list(running.items()):
        if p.poll() is not None:
            print(time.strftime("%H:%M"), "finished", rec, "exit", p.returncode, flush=True)
            del running[rec]
    while queue and len(running) < par:
        rec = queue.pop(0)
        prompt = (f"PASS=L\nClients record: {rec}\n\nLoad the market-proof skill and run the Library pass for this client, "
                  "following it exactly. Work unattended; never ask questions. Do not create a Research Briefs record, "
                  "publish anything, or call callback.py.")
        out = open(MP / "logs" / f"backfill-{rec}.log", "w")
        running[rec] = subprocess.Popen([claude_bin(), "-p", prompt, "--model", "opus", "--output-format", "stream-json", "--verbose",
                                         "--permission-mode", "acceptEdits", "--allowedTools",
                                         "Bash,Read,Write,Edit,Glob,Grep,Agent,Skill,WebFetch,WebSearch,ToolSearch"],
                                        cwd=str(MP), env=env, stdout=out, stderr=subprocess.STDOUT)
        print(time.strftime("%H:%M"), "started", rec, flush=True)
    time.sleep(20)
print("all done")
