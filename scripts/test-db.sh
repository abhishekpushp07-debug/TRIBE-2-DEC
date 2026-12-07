#!/usr/bin/env bash
# P002: create the test database tribe_test (owned by the dev role) once. Idempotent; prints no credentials.
set -euo pipefail
PSQL=(runuser -u postgres -- /usr/lib/postgresql/15/bin/psql -h /app/.pgdata/run -U postgres -qAt -v ON_ERROR_STOP=1)
[ "$("${PSQL[@]}" -c "select 1 from pg_database where datname='tribe_test'")" = "1" ] || "${PSQL[@]}" -c "create database tribe_test owner tribe_dev"
echo "test-db: tribe_test ready"
