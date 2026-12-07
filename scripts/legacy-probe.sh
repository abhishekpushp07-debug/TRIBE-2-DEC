#!/usr/bin/env bash
# P001 (REQ-1002, Q-1001, JRN-1001): is the legacy preview serving? It prints status codes and sizes only, never the URL.
#   bash /app/scripts/legacy-probe.sh
set -u
API_BASE=$(grep -E '^EXPO_PUBLIC_BACKEND_URL=' /app/mobile/.env | cut -d= -f2- | tr -d '"')
EXPO_BASE=$(grep -E '^EXPO_PACKAGER_PROXY_URL=' /app/mobile/.env | cut -d= -f2- | tr -d '"')
probe() { # label url
  local out
  out=$(curl -s -o /dev/null -m 60 -w '%{http_code} %{size_download}' "$2") || out="000 0"
  echo "$1 $out"
}
echo "at $(date -u +%FT%TZ)"
probe "preview /api/openapi.json" "$API_BASE/api/openapi.json"
probe "preview / (CRA via ingress)" "$API_BASE/"
probe "expo preview /" "$EXPO_BASE/"
probe "local :8001 /api/openapi.json" "http://127.0.0.1:8001/api/openapi.json"
probe "local :3000 /" "http://127.0.0.1:3000/"
probe "local :3001 /" "http://127.0.0.1:3001/"
BUNDLE=$(curl -s -m 30 "$EXPO_BASE/" | grep -o 'src="/[^"]*entry.bundle[^"]*"' | head -1 | sed -E 's/^src="//; s/"$//')
probe "expo preview web bundle" "$EXPO_BASE$BUNDLE"
