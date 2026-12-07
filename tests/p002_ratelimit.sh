#!/usr/bin/env bash
# JRN-1106: ~320 quick GETs from one client -> some 429 problem+json with Retry-After; then XFF spoof bypass check
P=$(grep ^EXPO_PUBLIC_BACKEND_URL /app/mobile/.env | cut -d= -f2-)
seq 1 330 | xargs -P 16 -I{} curl -s -o /dev/null -w '%{http_code}\n' "$P/api/health" | sort | uniq -c
echo "== one 429 sample"
curl -s -D /tmp/h429 "$P/api/health" -w "\n%{http_code}\n"; grep -iE 'retry-after|content-type' /tmp/h429
echo "== spoofed X-Forwarded-For (should still be 429 if keyed on real client)"
for ip in 1.2.3.4 5.6.7.8; do curl -s -o /dev/null -w "xff=$ip %{http_code}\n" -H "X-Forwarded-For: $ip" "$P/api/health"; done
echo "== in-pod direct call (different client key)"
curl -s -o /dev/null -w "local %{http_code}\n" http://127.0.0.1:8001/api/health
