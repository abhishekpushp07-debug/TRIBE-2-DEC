#!/usr/bin/env bash
# Shim keep-alive race probe: aiohttp pool keepalive 30 s vs Node keepAliveTimeout (default 5 s). Idle gaps near 5 s -> spurious 503?
node -e 'const h=require("http");console.log("node",process.version,"default keepAliveTimeout",new h.Server().keepAliveTimeout)'
bad=0; tot=0
for gap in 4.9 4.95 5.0 5.0 5.02 5.05 5.1 5.0 4.98 5.01 5.03 5.0 6 8 12; do
  sleep "$gap"
  c=$(curl -s -o /tmp/ka -w '%{http_code}' http://127.0.0.1:8001/api/health); tot=$((tot+1))
  [ "$c" != 200 ] && { bad=$((bad+1)); echo "gap=$gap -> $c $(head -c 120 /tmp/ka)"; }
done
echo "non-200: $bad / $tot"
grep -c '"status":' /dev/null >/dev/null
