#!/usr/bin/env bash
# Offline demo for attribution-dash: local D1 from the migrations, fake touches/bookings, run the worker.
# No Cloudflare login, no keys, no remote calls. Usage: bash ../demo/attribution.sh   (or: npm run demo in attribution-dash)
set -euo pipefail
export WRANGLER_SEND_METRICS=false CI=1
HERE="$(cd "$(dirname "$0")" && pwd)"
STATE="$HERE/.state/attribution"
OUT="$HERE/.out"
PORT="${PORT:-8798}"
rm -rf "$STATE"; mkdir -p "$STATE" "$OUT"
python3 "$HERE/gen_attr.py" "$OUT" >/dev/null
cd "$HERE/../attribution-dash"
npx wrangler d1 migrations apply DB -c wrangler.demo.jsonc --local --persist-to "$STATE"
npx wrangler d1 execute DB -c wrangler.demo.jsonc --local --persist-to "$STATE" --file "$OUT/attr.sql"
npx wrangler d1 execute FUNNEL -c wrangler.demo.jsonc --local --persist-to "$STATE" --file "$OUT/attr_funnel.sql"
echo "Open http://localhost:$PORT/"
exec npx wrangler dev -c wrangler.demo.jsonc --local --persist-to "$STATE" --port "$PORT"
