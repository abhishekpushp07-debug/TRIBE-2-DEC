#!/usr/bin/env bash
# JRN-1107 (iter 29): stop PostgreSQL -> immediate 503 DB_UNAVAILABLE -> self-heal 200 within 30 s (poll every 250 ms)
P=$(grep ^EXPO_PUBLIC_BACKEND_URL /app/mobile/.env | cut -d= -f2-)
APIPID=$(cat /app/.run/api.pid); WPID=$(cat /app/.run/worker.pid)
sudo bash /app/scripts/pg-bootstrap.sh stop; echo "stop rc=$?"
s=$(date +%s%3N)
curl -s -m 5 -D /tmp/pgh -o /tmp/pgb -w "first preview %{http_code}\n" "$P/api/health"; cat /tmp/pgb; echo; grep -iE 'content-type|retry-after' /tmp/pgh | tr -d '\r'
declare -A seen
for i in $(seq 1 150); do
  c=$(curl -s -m 3 -o /tmp/pgb -w '%{http_code}' "$P/api/health"); seen[$c]=$(( ${seen[$c]:-0} + 1 ))
  if [ "$c" = "200" ]; then echo "healed after $(( $(date +%s%3N) - s )) ms: $(cat /tmp/pgb)"; break; fi
  sleep 0.25
done
for k in "${!seen[@]}"; do echo "code $k x${seen[$k]}"; done
echo "api pid before=$APIPID after=$(cat /app/.run/api.pid); worker before=$WPID after=$(cat /app/.run/worker.pid)"
echo "api children: $(pgrep -fc apps/api/dist) worker: $(pgrep -fc apps/worker/dist)"
tail -n 6 /app/.run/shim.log
