#!/usr/bin/env bash
# P002 Q/S (ADR P001-V (a) step 4): put the shim over backend/server.py; uvicorn --reload applies it. Prints the time
# until /api/health on :8001 is served by NestJS.
set -euo pipefail
cd /app
s=$(date +%s%3N)
cp apps/shim/server.py backend/server.py
for _ in $(seq 1 600); do
  b=$(curl -s -m 2 http://127.0.0.1:8001/api/health || true)
  [ "$b" = '{"ok":true,"db":true}' ] && { echo "switch: NestJS serving /api on :8001 after $(( $(date +%s%3N) - s )) ms"; exit 0; }
  sleep 0.1
done
echo "switch: NOT serving after 60 s; run scripts/rollback-legacy.sh" >&2; exit 1
