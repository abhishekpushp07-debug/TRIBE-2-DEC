#!/usr/bin/env bash
# P002 iteration-29: shim rewrite (ASGI+aiohttp) proxy correctness: JRN-1101..1105, headers, bodies, redaction
set -u
P=$(grep '^EXPO_PUBLIC_BACKEND_URL=' /app/mobile/.env | cut -d= -f2-)
echo "== JRN-1101 health x3"
for i in 1 2 3; do curl -s -D /tmp/hh -o /tmp/h.json "$P/api/health"; grep -iE '^HTTP|x-correlation-id|cache-control|content-length' /tmp/hh | tr -d '\r'; cat /tmp/h.json; echo; done
echo "== JRN-1102 openapi"
curl -s -D /tmp/oh -o /tmp/o.json "$P/api/openapi.json"; grep -iE '^HTTP|content-length|content-type' /tmp/oh | tr -d '\r'
echo "bytes=$(wc -c </tmp/o.json)"; /root/.venv/bin/python -c "import json;print('openapi',json.load(open('/tmp/o.json'))['openapi'])"
(cd /app && echo "contract: $(npm run -s contract:check 2>&1 | tail -3)")
echo "== JRN-1103 404"; curl -s -i "$P/api/does-not-exist" | tr -d '\r' | grep -iE '^HTTP|content-type|^\{'; echo
echo "== JRN-1104 probe validation (planted value echo check)"
curl -s -w " [%{http_code}]\n" -X POST -H 'content-type: application/json' -d '{"handle":"SECRETECHO999!!","age":"zz","email":"echo.me@x"}' "$P/api/_probe/validate" | tee /tmp/v.txt
grep -c -e SECRETECHO999 -e echo.me /tmp/v.txt | sed 's/^/echo-hits=/'
curl -s -w " [%{http_code}]\n" -X POST -H 'content-type: text/plain' --data 'hi' "$P/api/_probe/validate"
echo "== JRN-1105 bodies"
/root/.venv/bin/python - <<'EOF'
open('/tmp/b70.json','w').write('{"x":"'+'a'*70000+'"}')
open('/tmp/b2m.json','w').write('{"x":"'+'a'*2_000_000+'"}')
EOF
curl -s -w " [%{http_code}] %{content_type}\n" -X POST -H 'content-type: application/json' --data-binary @/tmp/b70.json "$P/api/_probe/validate"
curl -s -w " [%{http_code}] %{content_type}\n" -X POST -H 'content-type: application/json' --data-binary @/tmp/b2m.json "$P/api/_probe/validate"
curl -s -w " [%{http_code}] %{content_type}\n" -X POST -H 'content-type: application/json' -H 'transfer-encoding: chunked' --data-binary @/tmp/b2m.json "$P/api/_probe/validate"
echo "-- local :8001 chunked 2MB and 70KB chunked, non-/api"
curl -s -w " [%{http_code}] %{content_type}\n" -X POST -H 'content-type: application/json' -H 'transfer-encoding: chunked' --data-binary @/tmp/b2m.json http://127.0.0.1:8001/api/_probe/validate
curl -s -w " [%{http_code}] %{content_type}\n" -X POST -H 'content-type: application/json' -H 'transfer-encoding: chunked' --data-binary @/tmp/b70.json http://127.0.0.1:8001/api/_probe/validate
curl -s -w " [%{http_code}]\n" -X POST -H 'content-type: application/json' -H 'transfer-encoding: chunked' -d '{"handle":1}' http://127.0.0.1:8001/api/_probe/validate
curl -s -i http://127.0.0.1:8001/ | tr -d '\r' | grep -iE '^HTTP|content-type|^\{'; echo
curl -s -w " [%{http_code}] %{content_type}\n" http://127.0.0.1:8001/apix
echo "== headers"
curl -s -i -X OPTIONS -H 'Origin: https://evil.example.com' -H 'Access-Control-Request-Method: POST' "$P/api/health" | tr -d '\r' | grep -iE '^HTTP|content-type|access-control|^\{'; echo
curl -s -I "$P/api/health" | tr -d '\r' | grep -iE '^HTTP|content-length|content-type'
curl -s -I http://127.0.0.1:8001/api/health | tr -d '\r' | grep -iE '^HTTP|content-length|content-type'
for u in /api/health /api/openapi.json /api/does-not-exist; do
  curl -s -D /tmp/lh -o /tmp/lb "http://127.0.0.1:8001$u"; cl=$(grep -i '^content-length' /tmp/lh | tr -d '\r' | awk '{print $2}'); echo "local $u content-length=$cl body=$(wc -c </tmp/lb)"
done
curl -s -w " [%{http_code}]\n" "$P/api/_probe/log?note=hello"
curl -s -w " [%{http_code}]\n" "$P/api/_probe/log?note=a%2Bb%26c%3Dd&x=1+2"
curl -s -w " [%{http_code}] %{content_type}\n" "$P/api/nope/a%2Fb"
curl -s -D - -o /dev/null -H 'Accept-Encoding: gzip' "$P/api/openapi.json" | tr -d '\r' | grep -iE '^HTTP|content-encoding|content-length'
curl -s --compressed -o /tmp/oz.json -w "compressed openapi [%{http_code}] %{size_download}\n" "$P/api/openapi.json"; /root/.venv/bin/python -c "import json;json.load(open('/tmp/oz.json'));print('gzip json ok')"
curl -s -D - -o /tmp/lz -H 'Accept-Encoding: gzip' http://127.0.0.1:8001/api/openapi.json | tr -d '\r' | grep -iE '^HTTP|content-encoding|content-length'; echo "local gz body=$(wc -c </tmp/lz)"
echo "-- correlation id passthrough"
curl -s -D - -o /dev/null -H 'x-correlation-id: 11111111-2222-4333-8444-555555555555' "$P/api/health" | tr -d '\r' | grep -i x-correlation
