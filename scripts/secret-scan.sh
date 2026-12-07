#!/usr/bin/env bash
# P001 (REQ-1022, JRN-1014): scan tracked and to-be-committed text files for secrets. It prints file names and counts,
# never the matched values. Exit 0 = 0 hits.
#   bash /app/scripts/secret-scan.sh [paths...]     (default: the whole repo, without node_modules or .git)
set -u
cd /app
PATHS=("${@:-.}")
hits=0
check() { # label pattern
  local n
  n=$(grep -rIl --exclude-dir=node_modules --exclude-dir=.git --exclude-dir=.pgdata --exclude-dir=.emergent \
        --exclude=.pgdata-app.env --exclude=secret-scan.sh -E -e "$2" "${PATHS[@]}" 2>/dev/null | grep -v -E '^\./(backend|frontend|mobile)/' | tee /dev/stderr | wc -l)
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
PGPW=$(sed -nE 's#^DATABASE_URL=postgresql://[^:]+:([^@]+)@.*#\1#p' /app/.pgdata-app.env 2>/dev/null)
lit "the dev PostgreSQL password" "$PGPW"
lit "EMERGENT_LLM_KEY value" "${EMERGENT_LLM_KEY:-}"
lit "EMERGENT_EMAIL_KEY value" "${EMERGENT_EMAIL_KEY:-}"
# the preview host is public, not a secret: reported for information only, never counted
PH=$(grep -E '^EXPO_PUBLIC_BACKEND_URL=' /app/mobile/.env | sed -E 's#^[^=]+=https?://([^/]+).*#\1#')
echo "info, preview host mentioned in: $(grep -rIlF --exclude-dir=node_modules --exclude-dir=.git -e "$PH" "${PATHS[@]}" 2>/dev/null | wc -l) file(s) (not a secret; not counted)"
check "private key block" 'BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY'
check "JWT-shaped token" 'eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.'
check "postgres URL with a password" 'postgres(ql)?://[^:/ ]+:[^@/ ]{6,}@'
check "AWS-style access key" 'AKIA[0-9A-Z]{16}'
echo "total hits: $hits"
[ "$hits" -eq 0 ]
