#!/usr/bin/env bash
# P006 S (REQ-1504, Q-1505): one command switches the Expo preview between the new app and the archived legacy app.
#   bash scripts/mobile-switch.sh rollback   # serve legacy/mobile (byte-identical to tag legacy/tribe-21-final)
#   bash scripts/mobile-switch.sh forward    # serve the new app committed at HEAD
#   add --dry-run to print the plan only. .env (protected URLs), node_modules and the Metro cache are never touched.
set -euo pipefail
cd "$(dirname "$0")/.."
dir="${1:-}"; dry="${2:-}"
case "$dir" in rollback|forward) ;; *) echo "usage: mobile-switch.sh rollback|forward [--dry-run]" >&2; exit 2;; esac
if [ "$dry" = "--dry-run" ]; then
  echo "stop: sudo supervisorctl stop mobile"
  if [ "$dir" = rollback ]; then echo "sync: rsync legacy/mobile/ → mobile/ with --delete (keep .env, keep node_modules, keep .metro-cache)"
  else echo "sync: git checkout HEAD -- mobile && git clean -fd mobile (keep .env, keep node_modules, keep .metro-cache)"; fi
  echo "install: yarn install --frozen-lockfile --prefer-offline in mobile/"
  echo "start: sudo supervisorctl start mobile"
  echo "verify: wait for http://127.0.0.1:3001/ 200 and print the seconds taken"
  exit 0
fi
s=$(date +%s%3N)
sudo supervisorctl stop mobile >/dev/null
if [ "$dir" = rollback ]; then
  rsync -a --delete --exclude node_modules --exclude .env --exclude .metro-cache --exclude .expo legacy/mobile/ mobile/
else
  git checkout HEAD -- mobile && git clean -fdq -e .env -e node_modules -e .metro-cache -e .expo mobile
fi
(cd mobile && yarn install --frozen-lockfile --prefer-offline --silent --non-interactive >/dev/null 2>&1)
sudo supervisorctl start mobile >/dev/null
for i in $(seq 1 1200); do
  [ "$(curl -s -m 3 -o /dev/null -w '%{http_code}' http://127.0.0.1:3001/ || true)" = 200 ] && { echo "mobile-switch: $dir serving after $(( $(date +%s%3N) - s )) ms"; exit 0; }
  sleep 0.1
done
echo "mobile-switch: :3001 not answering after 120 s" >&2; exit 1
