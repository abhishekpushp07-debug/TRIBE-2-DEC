#!/usr/bin/env bash
# P003 U: test database infrastructure. Creates the TEST-ONLY role test_provisioner (CREATEDB, nothing else; not superuser,
# not BYPASSRLS) whose URL goes to /app/.pgdata-app.env, then builds the migrated template that disposable test databases
# are cloned from (`node db/testdb.mjs template`). Idempotent; prints no credentials.
set -euo pipefail
ENVF=${PGAPP_ENV:-/app/.pgdata-app.env}
PSQL=(env PGOPTIONS=-cclient_min_messages=warning runuser -u postgres -- /usr/lib/postgresql/15/bin/psql -h /app/.pgdata/run -U postgres -qAt -v ON_ERROR_STOP=1)
if [ "$("${PSQL[@]}" -c "select 1 from pg_roles where rolname='test_provisioner'")" != "1" ]; then
  "${PSQL[@]}" -c "create role test_provisioner login createdb nosuperuser nobypassrls nocreaterole inherit"
fi
"${PSQL[@]}" -c "alter role test_provisioner inherit" -c "grant pg_signal_backend to test_provisioner"  # DROP DATABASE … WITH (FORCE) on clones  # owns its databases, so it may grant CREATE on their public schema
if ! grep -q '^PG_TEST_PROVISIONER_URL=' "$ENVF"; then
  PW=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 28)
  "${PSQL[@]}" -c "alter role test_provisioner password '$PW'"
  umask 077; printf 'PG_TEST_PROVISIONER_URL=postgresql://test_provisioner:%s@127.0.0.1:5432/postgres\n' "$PW" >> "$ENVF"; unset PW
fi
cd "$(dirname "$0")/.." && node db/testdb.mjs template
