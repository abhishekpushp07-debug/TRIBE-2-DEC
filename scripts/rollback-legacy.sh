#!/usr/bin/env bash
# P002 R (REQ-1121): one command puts legacy FastAPI back on :8001 by restoring backend/server.py from the legacy tag.
# uvicorn --reload applies it; if it has not answered within 45 s, the backend program is restarted. The NestJS and
# worker children keep running on side ports (harmless) until stopped.
set -euo pipefail
cd /app
s=$(date +%s%3N)
git checkout legacy/tribe-21-final -- backend/server.py
restarted=0
for i in $(seq 1 600); do
  n=$(curl -s -m 3 -o /dev/null -w '%{size_download}' http://127.0.0.1:8001/api/openapi.json || true)
  [ "$n" = "58572" ] && { echo "rollback: legacy FastAPI on :8001 after $(( $(date +%s%3N) - s )) ms (restarted=$restarted)"; exit 0; }
  if [ $i -eq 450 ] && [ $restarted -eq 0 ]; then sudo supervisorctl restart backend >/dev/null; restarted=1; fi
  sleep 0.1
done
echo "rollback: legacy not answering after 60 s" >&2; exit 1
