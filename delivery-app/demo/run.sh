#!/usr/bin/env bash
# Offline demo: a fake Airtable on 127.0.0.1:8801 (invented data, read-only) plus the app on :3010.
# No Airtable token, no Google sign-in, no outside network. Run `npm install` first. Usage: npm run demo
set -euo pipefail
cd "$(dirname "$0")/.."
export AIRTABLE_API_URL="http://127.0.0.1:8801/v0"
export AIRTABLE_TOKEN="demo-token-not-real"
export TEAM="Alex:alex@example.test,Jordan:jordan@example.test,Sam:sam@example.test"
export DEV_AUTH_EMAIL="alex@example.test"
export AUTH_SECRET="demo-only-not-a-secret"
export AUTH_TRUST_HOST=true
export NEXT_TELEMETRY_DISABLED=1
node --experimental-strip-types --no-warnings demo/airtable_stub.mts &
STUB=$!
trap 'kill $STUB 2>/dev/null || true' EXIT INT TERM
sleep 1
echo "Open http://localhost:3010/"
npx next dev -p 3010
