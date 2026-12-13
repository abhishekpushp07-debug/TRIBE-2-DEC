#!/usr/bin/env bash
# P001 (REQ-1022, JRN-1014): scan tracked and to-be-committed text files for secrets. It prints file names and counts,
# never the matched values. Exit 0 = 0 hits.
#   bash /app/scripts/secret-scan.sh [paths...]     (default: the whole repo, without node_modules or .git)
set -u
if [ "${1:-}" = "--selftest" ]; then  # P005 U: prove the scanner finds planted secrets
  d=$(mktemp -d); printf -- '-----BEGIN RSA PRIVATE KEY-----\nMIIplanted\n' > "$d/k.pem"; printf 'key=AKIA%s\n' ABCDEFGHIJKLMNOP > "$d/aws.txt"
  printf 'url=postgresql://u:%s@h/db\n' plantedpw99 > "$d/db.txt"
  n=$(bash "$0" "$d" 2>/dev/null | sed -nE 's/^total hits: ([0-9]+)/\1/p'); rm -rf "$d"
  echo "selftest: planted 3, found $n"; [ "$n" = 3 ]; exit
fi
cd "$(dirname "$0")/.."  # the repository this script lives in (the pod checkout or a fresh clone)
PATHS=("${@:-.}")
hits=0
check() { # label pattern
  local n
  n=$(grep -rIl --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=.pgdata --exclude-dir=.emergent \
        --exclude=.pgdata-app.env --exclude=secret-scan.sh -E -e "$2" "${PATHS[@]}" 2>/dev/null | grep -v -E '^\./(backend|frontend|mobile)/' | sed 's/^/  in: /' >&2; grep -rIl --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=.pgdata --exclude-dir=.emergent \
        --exclude=.pgdata-app.env --exclude=secret-scan.sh -E -e "$2" "${PATHS[@]}" 2>/dev/null | grep -v -E '^\./(backend|frontend|mobile)/' | wc -l)
  echo "$1: $n file(s)"
  hits=$((hits + n))
}
# values that exist on this pod, matched literally without printing them
lit() { # label value
  [ -n "$2" ] && [ ${#2} -ge 12 ] || { echo "$1: (not set)"; return; }
  local n
  n=$(grep -rIlF --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=.pgdata --exclude-dir=.emergent \
        --exclude=.pgdata-app.env -e "$2" "${PATHS[@]}" 2>/dev/null | wc -l)
  echo "$1: $n file(s)"
  hits=$((hits + n))
}
# every role password (P003+), from the env file where scripts/pg-bootstrap.sh writes it (P001-A.E): .pgdata-app.env beside
# the data dir, by default the main checkout's .pgdata, found the same way
PGDATA=${PGDATA:-$(dirname "$(git rev-parse --path-format=absolute --git-common-dir 2>/dev/null)")/.pgdata}
ENVF=${PGAPP_ENV:-$(dirname "$PGDATA")/.pgdata-app.env}
if [ -f "$ENVF" ]; then
  checked=0
  for k in PG_MIGRATOR_URL PG_APP_USER_URL PG_APP_WORKER_URL PG_TEST_PROVISIONER_URL; do
    v=$(sed -nE "s#^$k=postgresql://[^:]+:([^@]+)@.*#\\1#p" "$ENVF")
    [ ${#v} -ge 12 ] && checked=$((checked + 1))
    lit "the $k password" "$v"
  done
  unset v
  echo "role passwords: $checked of 4 checked"
else
  echo "role passwords: no env file at $ENVF; not checked"
fi
lit "EMERGENT_LLM_KEY value" "${EMERGENT_LLM_KEY:-}"
lit "EMERGENT_EMAIL_KEY value" "${EMERGENT_EMAIL_KEY:-}"
# the preview host is public, not a secret: reported for information only, never counted
PH=$(grep -E '^EXPO_PUBLIC_BACKEND_URL=' /app/mobile/.env | sed -E 's#^[^=]+=https?://([^/]+).*#\1#')
echo "info, preview host mentioned in: $(grep -rIlF --exclude-dir=node_modules --exclude-dir=.git -e "$PH" "${PATHS[@]}" 2>/dev/null | wc -l) file(s) (not a secret; not counted)"
check "private key block" 'BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY'
check "JWT-shaped token" 'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.'
check "postgres URL with a password" 'postgres(ql)?://[^:/ ]+:[^@/ ]{6,}@'
check "AWS-style access key" 'AKIA[0-9A-Z]{16}'
check "provider token" '(gh[pousr]_[A-Za-z0-9]{30,}|xox[abposr]-[A-Za-z0-9-]{10,}|sk[-_](live_|test_)?[A-Za-z0-9]{20,})'
echo "total hits: $hits"
[ "$hits" -eq 0 ]
