#!/usr/bin/env python3
"""Market Proof watcher: runs every 2 min from launchd. Uses no Claude unless there's a job.

- Research Briefs with Status = Requested            -> Status Researching, start headless Claude PASS=1
- Status = Ready for Scripting, Visual Brief Sent off,
  and the client's Copy Brief is filled               -> Status Building Visual Brief, start PASS=2
- A run whose process died without finishing          -> Status Needs Review (+ Run Log)
Claude login: an OAuth token from `claude setup-token`, stored in the macOS Keychain as service "market-proof-claude".
"""
import datetime, glob, json, os, pathlib, subprocess, sys

MP = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(MP))
import at  # noqa: E402

RUN, LOGS = MP / "run", MP / "logs"
RUN.mkdir(exist_ok=True)
LOGS.mkdir(exist_ok=True)
NOW = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")


def claude_bin():
    bins = glob.glob(str(pathlib.Path.home() / "Library/Application Support/Claude/claude-code/*/*/claude.app/Contents/MacOS/claude"))
    return sorted(bins, key=lambda p: [int(x) for x in p.split("/claude-code/")[1].split("/")[0].split(".")])[-1]


def token():
    return subprocess.run(["security", "find-generic-password", "-s", "market-proof-claude", "-w"],
                          capture_output=True, text=True).stdout.strip()


def alive(pid):
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def log(rec, f, line):
    at.update("briefs", rec, {"Run Log": ((f.get("Run Log") or "") + f"\n{NOW} {line}").strip()})


def start(rec, pss, note=""):
    prompt = (f"PASS={pss}\nResearch Brief record: {rec}\n{note}\nLoad the market-proof skill and run pass {pss} for this record, "
              "following it exactly. Work unattended: never ask questions; on failure follow the skill's failure rule.")
    env = dict(os.environ, CLAUDE_CODE_OAUTH_TOKEN=token(), CLAUDE_CODE_ENTRYPOINT="claude-desktop",  # enables the Artifact tool
               # the CLI once killed a backgrounded build 10 min after the last turn -> never stop bg tasks; allow 1h foreground Bash
               CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS="0", BASH_DEFAULT_TIMEOUT_MS="3600000", BASH_MAX_TIMEOUT_MS="3600000",
              
               PATH=f"{pathlib.Path.home()}/.local/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin")
    out = open(LOGS / f"{rec}-pass{pss}-{datetime.datetime.now():%Y%m%d-%H%M}.log", "w")
    p = subprocess.Popen([claude_bin(), "-p", prompt, "--model", "opus", "--output-format", "stream-json", "--verbose",
                          "--permission-mode", "acceptEdits",
                          "--allowedTools", "Bash,Read,Write,Edit,Glob,Grep,Agent,Skill,Artifact,WebFetch,WebSearch,ToolSearch"],
                         cwd=str(MP), env=env, stdout=out, stderr=subprocess.STDOUT, start_new_session=True)
    (RUN / f"{rec}.json").write_text(json.dumps({"pid": p.pid, "pass": pss, "started": NOW}))


def main():
    if not token():
        print("no token in Keychain (service market-proof-claude)")
        return
    # reap finished or dead runs
    for lf in RUN.glob("*.json"):
        rec, info = lf.stem, json.loads(lf.read_text())
        if alive(info["pid"]):
            continue
        lf.unlink()
        f = at.get("briefs", rec)["fields"]
        if f.get("Status") in ("Researching", "Building Visual Brief"):
            at.update("briefs", rec, {"Status": "Needs Review"})
            log(rec, f, f"pass {info['pass']} process ended without finishing (see logs/{rec}-pass{info['pass']}-*.log)")
    busy ={lf.stem for lf in RUN.glob("*.json")}
    req = at.listr("briefs", "{Status}='Requested'")
    print(NOW, "requested:", len(req), "busy:", len(busy), flush=True)
    for r in req:
        if r["id"] not in busy:
            at.update("briefs", r["id"], {"Status": "Researching"})
            log(r["id"], r["fields"], "pass 1 started")
            start(r["id"], 1)
    for r in at.listr("briefs", "AND({Status}='Ready for Scripting', NOT({Visual Brief Sent}))"):
        f = r["fields"]
        if r["id"] in busy or not f.get("Client"):
            continue
        if at.get("clients", f["Client"][0])["fields"].get("Copy Brief"):
            at.update("briefs", r["id"], {"Status": "Building Visual Brief"})
            log(r["id"], f, "pass 2 started (Copy Brief found)")
            start(r["id"], 2)
    rebuilds({lf.stem for lf in RUN.glob("*.json")})


def rebuilds(busy):
    for r in at.listr("briefs", "{Rebuild Brief}"):
        if r["id"] in busy:
            continue
        at.update("briefs", r["id"], {"Rebuild Brief": False, "Status": "Building Visual Brief"})
        log(r["id"], r["fields"], "rebuild requested: pass 2 started")
        start(r["id"], 2, "REBUILD=1 (Rebuild Brief was ticked: rebuild from the latest doc, no writer callback)")


if __name__ == "__main__":
    main()
