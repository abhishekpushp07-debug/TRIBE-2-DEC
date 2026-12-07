#!/usr/bin/env bash
# Keep-alive race probe v2: bursts of 20 parallel local requests (many pooled upstream conns), idle gap ~5 s, repeat
for r in $(seq 1 14); do
  seq 1 20 | xargs -P 20 -I{} curl -s -o /dev/null -w '%{http_code}\n' -H "x-forwarded-for: 10.77.0.$r" http://127.0.0.1:8001/api/health >> /tmp/kab.txt
  sleep 5.$(( (r % 5) * 2 ))
done
sort /tmp/kab.txt | uniq -c; rm -f /tmp/kab.txt
