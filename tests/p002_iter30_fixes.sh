#!/usr/bin/env bash
# P002 iteration 30: targeted retest of iteration 29 minor fixes (correlation id redaction, Date header, shim recovery)
set -u
P=$(grep EXPO_PUBLIC_BACKEND_URL /app/mobile/.env | cut -d= -f2-)
L=/app/.run/api.log
pass=0; fail=0
ok(){ echo "PASS: $*"; pass=$((pass+1)); }
ko(){ echo "FAIL: $*"; fail=$((fail+1)); }

echo "== dist contains UUID guard?"; grep -c 'uE000\|\\uE000' /app/apps/api/dist/src/log.js || echo "dist missing guard"

# 1. correlation id with all-digit last group
CID=11111111-2222-4333-8444-123456789012
H=$(curl -s -D- -o /dev/null -H "x-correlation-id: $CID" "$P/api/health")
echo "$H" | grep -qi "x-correlation-id: $CID" && ok "header echo $CID" || ko "header echo: $(echo "$H" | grep -i correlation)"
sleep 1
n=$(grep -c "\"correlationId\":\"$CID\"" $L); [ "$n" -ge 1 ] && ok "log line exact cid ($n)" || ko "log cid not found; $(grep 8444 $L | tail -2)"
grep -q '8444-\[number\]' $L && echo "NOTE: old mangled lines with 8444-[number] exist (pre-fix?)"; 

# generated ids
m=0; t=0
for i in $(seq 1 15); do
  c=$(curl -s -D- -o /dev/null "$P/api/health" | grep -i '^x-correlation-id' | awk '{print $2}' | tr -d '\r')
  t=$((t+1)); sleep 0.2
  grep -q "\"correlationId\":\"$c\"" $L && m=$((m+1)) || echo "  unmatched $c"
done
[ $m -eq $t ] && ok "generated ids matched $m/$t" || ko "generated ids matched $m/$t"
# synthetic: other digit-heavy uuids
for c in 00000000-0000-4000-8000-000000000000 12345678-1234-4123-8123-999999999999; do
  curl -s -o /dev/null -H "x-correlation-id: $c" "$P/api/nope"; sleep 0.5
  grep -q "\"correlationId\":\"$c\"" $L && ok "digit uuid $c kept" || ko "digit uuid $c mangled: $(grep -o 'correlationId":"[^"]*' $L | tail -1)"
done

# 2. redaction
TAG=i30t$(date +%s)
curl -s -o /dev/null "$P/api/nope/919811155566/$TAG?e=$TAG.user@example.com&x=1"
curl -s -o /dev/null "http://127.0.0.1:8001/api/nope/919811155566/$TAG?e=$TAG.user@example.com"
curl -s -o /dev/null "$P/api/health?q=919811155566&mail=$TAG.user@example.com"
sleep 1
h=$(cat $L /var/log/supervisor/backend.*.log /app/.run/shim.log /app/.run/worker.log 2>/dev/null | grep -c -e 919811155566 -e "$TAG.user@example.com" -e "user@example.com")
[ "$h" -eq 0 ] && ok "redaction 0 hits" || ko "redaction hits $h"
grep -c "$TAG" $L | xargs echo "  tag lines in api.log (redacted forms):"; grep "$TAG" $L | tail -2

# 3. Date/Server headers
d=$(curl -sD- -o /dev/null http://127.0.0.1:8001/api/health | grep -ci '^date:')
s=$(curl -sD- -o /dev/null http://127.0.0.1:8001/api/health | grep -ci '^server:')
[ "$d" = 1 ] && ok "one Date" || ko "Date count $d"
[ "$s" -le 1 ] && ok "server count $s" || ko "server count $s"
d2=$(curl -sD- -o /dev/null http://127.0.0.1:8001/api/nope | grep -ci '^date:'); [ "$d2" = 1 ] && ok "one Date on 404" || ko "404 Date $d2"
d3=$(curl -sD- -o /dev/null "$P/api/health" | grep -ci '^date:'); [ "$d3" = 1 ] && ok "one Date via preview" || ko "preview Date $d3"

# 4. shim
c=$(curl -s -o /dev/null -w '%{http_code}' "$P/api/health"); [ "$c" = 200 ] && ok "health 200" || ko "health $c"
r=$(curl -s -w ' %{http_code} %{content_type}' "$P/api/doesnotexist"); echo "$r" | grep -q 'NOT_FOUND.* 404 application/problem+json' && ok "404 problem" || ko "404: $r"
OLD=$(cat /app/.run/api.pid); kill -9 $OLD
r=$(curl -s -D /tmp/h30 -w ' %{http_code}' "$P/api/health"); echo "  during kill: $r"
grep -i 'content-type\|retry-after' /tmp/h30
echo "$r" | grep -q 'UPSTREAM_UNAVAILABLE.* 503' && ok "503 UPSTREAM_UNAVAILABLE" || ko "kill window: $r"
st=$(date +%s%N); got=0
for i in $(seq 1 120); do c=$(curl -s -o /dev/null -w '%{http_code}' "$P/api/health"); [ "$c" = 200 ] && { got=1; break; }; sleep 0.25; done
ms=$(( ($(date +%s%N)-st)/1000000 ))
[ $got = 1 ] && ok "recovered 200 in ${ms}ms (new pid $(cat /app/.run/api.pid), old $OLD)" || ko "no recovery"
sleep 3
na=$(pgrep -fc 'apps/api/dist'); nw=$(pgrep -fc 'apps/worker/dist')
[ "$na" = 1 ] && [ "$nw" = 1 ] && ok "1 api + 1 worker" || ko "api=$na worker=$nw"
echo "TOTAL pass=$pass fail=$fail"
