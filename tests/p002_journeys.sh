#!/usr/bin/env bash
# P002 preview journeys JRN-1101..1105 (read-only HTTP checks through the preview URL)
P=$(grep ^EXPO_PUBLIC_BACKEND_URL /app/mobile/.env | cut -d= -f2-)
echo "== JRN-1101 health x3"
for i in 1 2 3; do curl -s -D /tmp/h$i -o /tmp/b$i "$P/api/health" -w "%{http_code} "; cat /tmp/b$i; echo; grep -iE 'x-correlation-id|cache-control|content-type' /tmp/h$i; done
echo "== JRN-1102 openapi"
curl -s "$P/api/openapi.json" -o /tmp/oa.json -w "%{http_code} %{size_download}\n"
node -e '
const o=require("/tmp/oa.json");console.log("openapi",o.openapi);
const h=o.paths&&o.paths["/api/health"];console.log("health get opId",h&&h.get&&h.get.operationId);
const ids=[];for(const [p,m] of Object.entries(o.paths||{}))for(const k of Object.keys(m))ids.push(m[k].operationId);
console.log("paths",Object.keys(o.paths||{}),"ops",ids.length,"dupOpIds",ids.length-new Set(ids).size);'
echo "== JRN-1103 404"
curl -s -D /tmp/h404 "$P/api/does-not-exist" -w "\n%{http_code}\n"; grep -i content-type /tmp/h404
echo "== JRN-1104 validate"
curl -s -X POST -H 'content-type: application/json' -d '{"handle":"X!","age":12,"email":"no"}' "$P/api/_probe/validate" -w "\n%{http_code}\n" | tee /tmp/v.json
grep -c -E '"X!"|"no"|:12[,}]' /tmp/v.json && echo "ECHO FOUND?" || echo "no echo"
echo "== JRN-1104 wrong content-type"
curl -s -X POST -H 'content-type: text/plain' -d 'hello' "$P/api/_probe/validate" -w "\n%{http_code}\n"
echo "== JRN-1104 malformed json"
curl -s -X POST -H 'content-type: application/json' -d '{"handle":' "$P/api/_probe/validate" -w "\n%{http_code}\n"
echo "== JRN-1104 valid body"
curl -s -X POST -H 'content-type: application/json' -d '{"handle":"priya_k","age":20,"email":"a@b.co"}' "$P/api/_probe/validate" -w "\n%{http_code}\n"
echo "== JRN-1105 413"
node -e 'process.stdout.write(JSON.stringify({handle:"a".repeat(70*1024)}))' > /tmp/big.json
ls -l /tmp/big.json | awk '{print $5}'
curl -s -D /tmp/h413 -X POST -H 'content-type: application/json' --data-binary @/tmp/big.json "$P/api/_probe/validate" -w "\n%{http_code}\n"; grep -i content-type /tmp/h413
node -e 'process.stdout.write(JSON.stringify({handle:"a".repeat(2*1024*1024)}))' > /tmp/big2.json
curl -s -X POST -H 'content-type: application/json' --data-binary @/tmp/big2.json "$P/api/_probe/validate" -w "\n%{http_code}\n" | tail -c 400
echo "== chunked 100KB"
curl -s -X POST -H 'content-type: application/json' -H 'Transfer-Encoding: chunked' --data-binary @/tmp/big.json "$P/api/_probe/validate" -w "\n%{http_code}\n"
