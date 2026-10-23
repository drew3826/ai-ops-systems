#!/usr/bin/env python3
"""Read a copy brief Google Doc as markdown through the Market Proof Apps Script.

usage: read_doc.py <google doc url or id> [out.md]
Needs config.json -> gdoc_reader_url (see config.example.json) and the Keychain secret "market-proof-gdoc-key".
"""
import json, re, subprocess, sys, pathlib, urllib.parse, urllib.request

cfg = json.loads((pathlib.Path(__file__).parent / "config.json").read_text())
key = subprocess.run(["security", "find-generic-password", "-s", "market-proof-gdoc-key", "-w"],
                     capture_output=True, text=True).stdout.strip()
m = re.search(r"/d/([A-Za-z0-9_-]{20,})", sys.argv[1])
doc_id = m.group(1) if m else sys.argv[1]
url = cfg["gdoc_reader_url"] + "?" + urllib.parse.urlencode({"id": doc_id, "key": key})
d = json.loads(urllib.request.urlopen(url, timeout=60).read())
if d.get("error"):
    sys.exit("doc reader error: " + d["error"])
if len(sys.argv) > 2:
    pathlib.Path(sys.argv[2]).write_text(d["markdown"])
    print(f"{d['name']}: {len(d['markdown'])} chars -> {sys.argv[2]}")
else:
    print(d["markdown"])
