#!/usr/bin/env bash
# JRN-1107: stop PostgreSQL, expect 503 DB_UNAVAILABLE, then self-heal to 200 within 30 s
P=$(grep ^EXPO_PUBLIC_BACKEND_URL /app/mobile/.env | cut -d= -f2-)
APIPID=$(cat /app/.run/api.pid)
sudo bash /app/scripts/pg-bootstrap.sh stop; echo "stop rc=$?"
s=$(date +%s%3N)
curl -s -m 5 -w " %{http_code}\n" http://127.0.0.1:8001/api/health
curl -s -m 5 -w " %{http_code}\n" "$P/api/health"
for i in $(seq 1 60); do
  c=$(curl -s -m 3 -o /tmp/pgb -w '%{http_code}' "$P/api/health")
  if [ "$c" = "200" ]; then echo "healed after $(( $(date +%s%3N) - s )) ms: $(cat /tmp/pgb)"; break; fi
  [ $((i % 5)) = 1 ] && echo "t+$(( $(date +%s%3N) - s ))ms $c $(head -c 120 /tmp/pgb)"
  sleep 0.5
done
echo "api pid before=$APIPID after=$(cat /app/.run/api.pid) alive=$(kill -0 $APIPID 2>/dev/null && echo yes || echo no)"
echo "api children: $(pgrep -fc apps/api/dist) worker: $(pgrep -fc apps/worker/dist)"
tail -n 5 /app/.run/shim.log
grep -E '"boot_failed"|uncaught|Unhandled' /app/.run/api.log | tail -3
