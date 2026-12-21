#!/usr/bin/env bash
# P003-A.V (REQ-1221). Local only. Run make testdb and make build first.
set -euo pipefail
if (($#)); then
  echo "usage: bash scripts/restore-smoke.sh" >&2
  exit 2
fi
cd "$(dirname "$0")/.."
psql=(bash scripts/pg-local.sh psql -X -w -qAt -v ON_ERROR_STOP=1 -d)
isolation() {
  ISOLATION_DB=$1 node --test --test-reporter=dot apps/api/dist/test/isolation.test.js >/dev/null
}
counts() {
  "${psql[@]}" "$1" -c 'SELECT (SELECT count(*) FROM _spine_probe.accounts),
                     (SELECT count(*) FROM _spine_probe.notes),
                     (SELECT count(*) FROM public.schema_migrations)'
}

# Only drop databases this invocation created. Never rebuild the shared template.
created=()
cleanup() {
  local rc=$? db
  for db in "${created[@]}"; do
    "${psql[@]}" postgres -c "DROP DATABASE $db" || rc=1
  done
  if ((rc == 0)); then
    echo "restore-smoke: OK (accounts|notes|migrations: $before)"
  fi
  exit "$rc"
}
trap cleanup EXIT
id=$(od -An -N 8 -tx1 /dev/urandom | tr -d ' \n')
src=t_backup_$id
dst=t_restore_$id
"${psql[@]}" postgres -c "CREATE DATABASE $src TEMPLATE tribe_template OWNER test_provisioner"
created+=("$src")
"${psql[@]}" postgres -c "CREATE DATABASE $dst TEMPLATE template0 OWNER test_provisioner"
created+=("$dst")
isolation "$src"
before=$(counts "$src")
bash scripts/pg-local.sh pg_dump -Fc "$src" |
  bash scripts/pg-local.sh pg_restore --exit-on-error -d "$dst"
restored=$(counts "$dst")
if [[ ! $before =~ ^[1-9][0-9]*\|[1-9][0-9]*\|[1-9][0-9]*$ || $before != "$restored" ]]; then
  echo "restore-smoke: empty or mismatched account, note or migration counts" >&2
  exit 1
fi
node db/lint.mjs db "$dst" >/dev/null
isolation "$dst"
