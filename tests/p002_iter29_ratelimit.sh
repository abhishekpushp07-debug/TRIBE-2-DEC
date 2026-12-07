#!/usr/bin/env bash
# JRN-1106 (iter 29, v2): one client, sequential 330 GETs on one keep-alive connection (curl -K) -> 429 + Retry-After; spoof checks right after
P=$(grep ^EXPO_PUBLIC_BACKEND_URL /app/mobile/.env | cut -d= -f2-)
: > /tmp/rl29.cfg
for i in $(seq 1 330); do printf 'url = "%s/api/health"\noutput = "/dev/null"\nwrite-out = "%%{http_code}\\n"\n' "$P" >> /tmp/rl29.cfg; done
s=$(date +%s%3N)
curl -s -K /tmp/rl29.cfg > /tmp/rl29.txt
echo "elapsed $(( $(date +%s%3N) - s )) ms; first 429 at #$(grep -n 429 /tmp/rl29.txt | head -1 | cut -d: -f1)"; sort /tmp/rl29.txt | uniq -c
curl -s -D /tmp/h429 "$P/api/health" -w "\n%{http_code}\n"; grep -iE '^HTTP|retry-after|content-type' /tmp/h429 | tr -d '\r'
for ip in 1.2.3.4 5.6.7.8 "9.9.9.9, 10.0.0.1"; do curl -s -o /dev/null -w "xff=[$ip] %{http_code}\n" -H "X-Forwarded-For: $ip" "$P/api/health"; done
curl -s -o /dev/null -w "xreal-ip spoof %{http_code}\n" -H "X-Real-IP: 7.7.7.7" "$P/api/health"
curl -s -o /dev/null -w "in-pod local %{http_code}\n" http://127.0.0.1:8001/api/health
