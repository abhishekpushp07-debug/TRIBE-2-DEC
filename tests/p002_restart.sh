#!/usr/bin/env bash
# JRN-1108: backend restart + kill -9 of NestJS child; health back within 30 s; no duplicate children
P=$(grep ^EXPO_PUBLIC_BACKEND_URL /app/mobile/.env | cut -d= -f2-)
wait200() { s=$(date +%s%3N); for i in $(seq 1 300); do c=$(curl -s -m 2 -o /tmp/w -w '%{http_code}' "$1"); [ "$c" = 200 ] && { echo "200 after $(( $(date +%s%3N) - s )) ms $(cat /tmp/w)"; return; }; sleep 0.1; done; echo "NOT 200 in 30s (last $c)"; }
echo "== restart backend"; sudo supervisorctl restart backend; wait200 "$P/api/health"
sleep 3; echo "api: $(pgrep -fc apps/api/dist) worker: $(pgrep -fc apps/worker/dist)"
echo "== kill -9 api"; old=$(cat /app/.run/api.pid); kill -9 $old; curl -s -m 3 -w " %{http_code}\n" "$P/api/health"; wait200 "$P/api/health"
sleep 3; echo "old=$old new=$(cat /app/.run/api.pid) api: $(pgrep -fc apps/api/dist) worker: $(pgrep -fc apps/worker/dist)"
echo "== kill -9 worker"; w=$(cat /app/.run/worker.pid); kill -9 $w; sleep 8; echo "old=$w new=$(cat /app/.run/worker.pid) worker: $(pgrep -fc apps/worker/dist)"
echo "== double restart backend quickly"; sudo supervisorctl restart backend; sleep 1; sudo supervisorctl restart backend; wait200 "$P/api/health"
sleep 4; echo "api: $(pgrep -fc apps/api/dist) worker: $(pgrep -fc apps/worker/dist)"; pgrep -fa 'apps/(api|worker)/dist'
