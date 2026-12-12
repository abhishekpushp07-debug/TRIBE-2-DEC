#!/usr/bin/env bash
# P003 U: test database infrastructure. Creates the TEST-ONLY role test_provisioner (CREATEDB, nothing else; not superuser,
# not BYPASSRLS) whose URL goes to the env file, then builds the migrated template that disposable test databases
# are cloned from (`node db/testdb.mjs template`). Idempotent; prints no credentials.
set -euo pipefail
# P001-A.E (D-201): PostgreSQL 18 and the bootstrap's defaults (scripts/pg-bootstrap.sh): PGDATA places the env file too.
PGBIN=${PGBIN:-/usr/lib/postgresql/18/bin}
PGDATA=${PGDATA:-$(dirname "$(git -C "$(dirname "$0")" rev-parse --path-format=absolute --git-common-dir)")/.pgdata}
PGPORT=${PGPORT:-5432}
export PGAPP_ENV=${PGAPP_ENV:-$(dirname "$PGDATA")/.pgdata-app.env}
ENVF=$PGAPP_ENV
PSQL=(env PGOPTIONS=-cclient_min_messages=warning runuser -u postgres -- "$PGBIN/psql" -h "$PGDATA/run" -p "$PGPORT" -U postgres -qAt -v ON_ERROR_STOP=1)
if [ "$("${PSQL[@]}" -c "select 1 from pg_roles where rolname='test_provisioner'")" != "1" ]; then
  "${PSQL[@]}" -c "create role test_provisioner login createdb nosuperuser nobypassrls nocreaterole inherit"
fi
"${PSQL[@]}" -c "alter role test_provisioner inherit" -c "grant pg_signal_backend to test_provisioner"  # DROP DATABASE … WITH (FORCE) on clones  # owns its databases, so it may grant CREATE on their public schema
# A missing URL, or one that does not log in (a new or lost data dir), is replaced (P001-A.E).
url=$(sed -n 's/^PG_TEST_PROVISIONER_URL=//p' "$ENVF" 2>/dev/null | head -1 || true)
if [ -z "$url" ] || ! PGCONNECT_TIMEOUT=5 "$PGBIN/psql" -X -qAt "$url" -c "select 1" >/dev/null 2>&1; then
  PW=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 28)
  "${PSQL[@]}" -c "alter role test_provisioner password '$PW'"
  umask 077; tmp=$(mktemp); grep -v '^PG_TEST_PROVISIONER_URL=' "$ENVF" > "$tmp" || true
  printf 'PG_TEST_PROVISIONER_URL=postgresql://test_provisioner:%s@127.0.0.1:%s/postgres\n' "$PW" "$PGPORT" >> "$tmp"
  mv "$tmp" "$ENVF"; chmod 600 "$ENVF"; unset PW
fi
unset url
cd "$(dirname "$0")/.." && node db/testdb.mjs template
