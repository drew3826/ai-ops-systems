#!/usr/bin/env python3
"""Tiny Airtable REST helper for the market-proof pipeline.

  at.py get <table> <rec>                 -> record JSON
  at.py list <table> '<formula>' [fields] -> records JSON (all pages)
  at.py update <table> <rec> '<json>'     -> updated record (typecast on, so new select options are created)
Config from environment variables: AIRTABLE_TOKEN, AIRTABLE_BASE_ID (never printed).
"""
import json, os, sys, pathlib, urllib.request, urllib.parse

BASE = os.environ.get("AIRTABLE_BASE_ID", "appXXXXXXXXXXXXXX")
TOKEN = os.environ.get("AIRTABLE_TOKEN", "")
# Table ids: set TABLE_<NAME> env vars, or edit the placeholders.
TABLES = {k: os.environ.get(f"TABLE_{k.upper()}", f"tblXXXXXXXXXX{k}") for k in ("briefs", "refs", "clients", "intake", "concepts", "batches")}


def req(method, path, body=None):
    r = urllib.request.Request(f"https://api.airtable.com/v0/{BASE}/{path}", method=method,
                               data=json.dumps(body).encode() if body is not None else None,
                               headers={"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/json"})
    return json.loads(urllib.request.urlopen(r, timeout=60).read())


def get(table, rec):
    return req("GET", f"{TABLES.get(table, table)}/{rec}")


def listr(table, formula="", fields=None):
    out, offset = [], None
    while True:
        q = {"filterByFormula": formula} if formula else {}
        if offset:
            q["offset"] = offset
        qs = urllib.parse.urlencode(q) + "".join(f"&fields%5B%5D={urllib.parse.quote(f)}" for f in fields or [])
        d = req("GET", f"{TABLES.get(table, table)}?{qs}")
        out += d["records"]
        offset = d.get("offset")
        if not offset:
            return out


def update(table, rec, fields):
    return req("PATCH", f"{TABLES.get(table, table)}/{rec}", {"fields": fields, "typecast": True})


if __name__ == "__main__":
    cmd, table = sys.argv[1], sys.argv[2]
    if cmd == "get":
        res = get(table, sys.argv[3])
    elif cmd == "list":
        res = listr(table, sys.argv[3] if len(sys.argv) > 3 else "", sys.argv[4].split(",") if len(sys.argv) > 4 else None)
    elif cmd == "update":
        res = update(table, sys.argv[3], json.loads(sys.argv[4]))
    print(json.dumps(res, indent=1))
