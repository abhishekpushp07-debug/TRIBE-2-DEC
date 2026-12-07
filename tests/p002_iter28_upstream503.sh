#!/usr/bin/env bash
# P002 iteration-28 FIX2: kill -9 NestJS api -> preview 503 UPSTREAM_UNAVAILABLE problem+json, then 200 within 30 s, 1 api child
P=$(grep '^EXPO_PUBLIC_BACKEND_URL=' /app/mobile/.env | cut -d= -f2-)
OLD=$(cat /app/.run/api.pid); echo "old api pid=$OLD"
kill -9 "$OLD"; T0=$(date +%s.%N)
curl -s -D /tmp/f2h.txt -o /tmp/f2b.json "$P/api/health"
grep -iE '^HTTP|content-type|retry-after|x-correlation-id|cache-control|^server' /tmp/f2h.txt; cat /tmp/f2b.json; echo
for i in $(seq 1 60); do
  c=$(curl -s -o /dev/null -w '%{http_code}' "$P/api/health")
  if [ "$c" = 200 ]; then python3 -c "import sys;print(\"200 after %.2fs\" % (float(sys.argv[1])-float(sys.argv[2])))" "$(date +%s.%N)" "$T0"; break; fi
  sleep 0.5
done
sleep 3
echo "new api pid=$(cat /app/.run/api.pid) api children=$(pgrep -fc 'apps/api/dist/src/main.js') worker children=$(pgrep -fc 'apps/worker/dist/src/main.js')"
