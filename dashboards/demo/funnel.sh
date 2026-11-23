#!/usr/bin/env bash
# Offline demo for funnel-dash: build a local D1 from the migrations, load fake data, run the worker.
# No Cloudflare login, no keys, no remote calls. Usage: bash ../demo/funnel.sh   (or: npm run demo in funnel-dash)
set -euo pipefail
export WRANGLER_SEND_METRICS=false CI=1
HERE="$(cd "$(dirname "$0")" && pwd)"
STATE="$HERE/.state/funnel"
OUT="$HERE/.out"
PORT="${PORT:-8799}"
rm -rf "$STATE"; mkdir -p "$STATE" "$OUT"
python3 "$HERE/gen_seed.py" > "$OUT/funnel.sql"
cd "$HERE/../funnel-dash"
npx wrangler d1 migrations apply DB -c wrangler.demo.jsonc --local --persist-to "$STATE"
npx wrangler d1 execute DB -c wrangler.demo.jsonc --local --persist-to "$STATE" --file "$OUT/funnel.sql"
echo "Open http://localhost:$PORT/"
exec npx wrangler dev -c wrangler.demo.jsonc --local --persist-to "$STATE" --port "$PORT"
