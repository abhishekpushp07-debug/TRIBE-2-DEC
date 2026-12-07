#!/usr/bin/env bash
# P002 iteration-28 retest: FIX1 access-log, FIX2 503 upstream, FIX4 bare phone, FIX5 415, quick regressions
set -u
P=$(grep '^EXPO_PUBLIC_BACKEND_URL=' /app/mobile/.env | cut -d= -f2-)
TAG="n$(date +%s)"
EM="new.planted3.${TAG}@example.com"; PH="919811122233"; SIG="plantedmediatoken99${TAG}"
echo "== FIX1/FIX4 planted values tag=$TAG"
curl -s -o /dev/null -w "health-q %{http_code}\n" "$P/api/health?email=$EM&phone=$PH&sig=$SIG"
curl -s -o /dev/null -w "nope-path %{http_code}\n" "$P/api/nope/$PH?sig=$SIG"
curl -s -o /dev/null -w "nope-email %{http_code}\n" "$P/api/nope/$EM/$PH"
curl -s -o /dev/null -w "probe-q %{http_code}\n" -X POST -H 'content-type: application/json' -d '{}' "$P/api/_probe/validate?email=$EM&phone=$PH"
sleep 2
for f in /var/log/supervisor/backend.out.log /var/log/supervisor/backend.err.log /app/.run/api.log /app/.run/shim.log /app/.run/worker.log; do
  for v in "$EM" "$PH" "$SIG" "$TAG"; do
    printf "%s %s hits=%s\n" "$f" "$v" "$(grep -cF -- "$v" "$f" 2>/dev/null || echo 0)"
  done
done
echo "-- api.log last nope routes:"; grep -F '/api/nope' /app/.run/api.log | tail -3
echo "== FIX5 415"
curl -s -i -X POST -H 'content-type: text/plain' --data 'hi' "$P/api/_probe/validate" | grep -iE '^HTTP|content-type|UNSUPPORTED|^\{' 
echo; curl -s -w " [%{http_code}]\n" -X POST -H 'content-type: application/json' -d '{"handle":1}' "$P/api/_probe/validate"
curl -s -w " [%{http_code}]\n" -X POST -H 'content-type: application/merge-patch+json' -d '{"handle":1}' "$P/api/_probe/validate"
curl -s -w " [%{http_code}]\n" -X POST -H 'content-type: application/x-www-form-urlencoded' -d 'a=b' "$P/api/_probe/validate"
curl -s -w " [%{http_code}]\n" -X POST -d '' "$P/api/_probe/validate"
echo "== JRN-1101"
for i in 1 2 3; do curl -s -D - -o /tmp/h.json "$P/api/health" | grep -iE '^HTTP|x-correlation-id|cache-control'; cat /tmp/h.json; echo; done
echo "== JRN-1103"; curl -s -w " [%{http_code}] %{content_type}\n" "$P/api/does-not-exist"
echo "== JRN-1105"; head -c 70000 /dev/zero | tr '\0' 'a' | sed 's/^/{"x":"/;s/$/"}/' > /tmp/big.json
curl -s -w " [%{http_code}]\n" -X POST -H 'content-type: application/json' --data-binary @/tmp/big.json "$P/api/_probe/validate"
