#!/usr/bin/env bash
# JRN-1108 (iter 29): backend restart + kill -9 api -> 200 within 30 s; kill window 503 UPSTREAM_UNAVAILABLE retry-after 2 (no HTML); 1 api + 1 worker
P=$(grep ^EXPO_PUBLIC_BACKEND_URL /app/mobile/.env | cut -d= -f2-)
wait200() { s=$(date +%s%3N); for i in $(seq 1 120); do c=$(curl -s -m 2 -D /tmp/wh -o /tmp/w -w '%{http_code}' "$1"); [ "$c" = 200 ] && { echo "200 after $(( $(date +%s%3N) - s )) ms $(cat /tmp/w)"; return; }; [ "$c" != 503 ] && [ "$c" != 000 ] && echo "  interim $c $(grep -i content-type /tmp/wh | tr -d '\r') $(head -c 100 /tmp/w)"; sleep 0.25; done; echo "NOT 200 in 30s (last $c)"; }
echo "== restart backend"; sudo supervisorctl restart backend; wait200 "$P/api/health"
sleep 4; echo "api: $(pgrep -fc apps/api/dist) worker: $(pgrep -fc apps/worker/dist)"
echo "== kill -9 api"; old=$(cat /app/.run/api.pid); kill -9 $old
curl -s -m 3 -D /tmp/kh -o /tmp/kb -w "kill-window preview %{http_code}\n" "$P/api/health"; grep -iE 'content-type|retry-after|x-correlation-id|^server' /tmp/kh | tr -d '\r'; cat /tmp/kb; echo
curl -s -m 3 -D /tmp/kh2 -o /tmp/kb2 -w "kill-window POST %{http_code}\n" -X POST -H 'content-type: application/json' -d '{}' http://127.0.0.1:8001/api/_probe/validate; head -c 200 /tmp/kb2; echo
wait200 "$P/api/health"
sleep 4; echo "old=$old new=$(cat /app/.run/api.pid) api: $(pgrep -fc apps/api/dist) worker: $(pgrep -fc apps/worker/dist)"
pgrep -fa 'apps/(api|worker)/dist'
