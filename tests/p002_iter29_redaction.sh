#!/usr/bin/env bash
# JRN-1111 (iter 29): planted values in query + path through the new ASGI shim -> 0 hits in all logs
P=$(grep '^EXPO_PUBLIC_BACKEND_URL=' /app/mobile/.env | cut -d= -f2-)
TAG="i29t$(date +%s)"
EM="planted29.${TAG}@example.com"; PH="919877766655"; SIG="sigplanted29${TAG}"
for f in /var/log/supervisor/backend.out.log /var/log/supervisor/backend.err.log; do echo "$f lines-before=$(wc -l <"$f")"; done
curl -s -o /dev/null -w "health-q %{http_code}\n" "$P/api/health?email=$EM&phone=$PH&sig=$SIG"
curl -s -o /dev/null -w "nope-path %{http_code}\n" "$P/api/nope/$PH/$EM?sig=$SIG"
curl -s -o /dev/null -w "nope-tag %{http_code}\n" "$P/api/u/$TAG/$SIG"
curl -s -o /dev/null -w "probe-q %{http_code}\n" -X POST -H 'content-type: application/json' -d "{\"email\":\"$EM\"}" "$P/api/_probe/validate?email=$EM&phone=$PH"
curl -s -o /dev/null -w "non-api %{http_code}\n" "http://127.0.0.1:8001/x/$TAG/$EM?sig=$SIG"
curl -s -o /dev/null -w "big %{http_code}\n" -X POST -H 'content-type: application/json' --data-binary @/tmp/b2m.json "$P/api/_probe/validate?sig=$SIG"
curl -s -o /dev/null -w "head %{http_code}\n" -I "$P/api/health?sig=$SIG"
sleep 2
for f in /var/log/supervisor/backend.out.log /var/log/supervisor/backend.err.log /app/.run/api.log /app/.run/shim.log /app/.run/worker.log; do
  h=0; for v in "$EM" "$PH" "$SIG" "$TAG"; do n=$(grep -cF -- "$v" "$f" 2>/dev/null); h=$((h + ${n:-0})); done
  echo "$f hits=$h"
done
for f in /var/log/supervisor/backend.out.log /var/log/supervisor/backend.err.log; do echo "$f lines-after=$(wc -l <"$f")"; done
grep -F '/api/nope' /app/.run/api.log | tail -1; grep -F '/api/u/' /app/.run/api.log | tail -1
