#!/usr/bin/env bash
# Build the AE project: python config -> build.jsx in the open After Effects -> print log.  usage: run.sh [S05,S06 ...]
# Needs macOS + Adobe After Effects 2026 open. Not runnable without it.
set -e
cd "$(dirname "$0")/.."
python3 scripts/gen_config.py >/dev/null
printf 'var PROJECT_ROOT = "%s";\nvar BUILD_ONLY = "%s";\n#include "build.jsx"\n' "$PWD" "${1:-}" > ae/jsx/_only.jsx; J="$PWD/ae/jsx/_only.jsx"
osascript -e "with timeout of 1200 seconds" -e "tell application \"Adobe After Effects 2026\" to DoScriptFile \"$J\"" -e "end timeout" >/dev/null
cat ae/ae_log.txt
