#!/bin/zsh
# Creates a long-lived Claude Code token and saves it straight into the Keychain
# (service "market-proof-claude") without ever printing it.
C=$(ls -d "$HOME"/Library/Application\ Support/Claude/claude-code/*/*/claude.app/Contents/MacOS/claude | sort -V | tail -1)
echo "Opening sign-in... approve it in your browser, then come back here."
OUT=$("$C" setup-token 2>&1)
T=$(printf '%s\n' "$OUT" | awk '/OAuth token/{f=1;next} f&&NF==0&&t!=""{exit} f&&NF{t=t $1} END{print t}')
unset OUT
if [[ "$T" != sk-ant-oat01-* || ${#T} -lt 90 ]]; then
  echo "Couldn't read the token from the sign-in output. Nothing was saved. Tell Claude."
  unset T; exit 1
fi
security add-generic-password -U -s market-proof-claude -a "$USER" -w "$T"
echo "Saved. Token length: ${#T}"
unset T
