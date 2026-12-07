#!/usr/bin/env bash
# P003 V (REQ-1221): logical backup and restore smoke. A clone is seeded by the isolation suite, dumped with pg_dump -Fc,
# restored into a spare database with pg_restore (owners, grants and row policies preserved), checked by the database
# lint (forced RLS everywhere), and the isolation suite runs again against the restore. Deep drills are G22.
set -euo pipefail
cd "$(dirname "$0")/.."
PGB=/usr/lib/postgresql/15/bin; SOCK=/app/.pgdata/run
asp() { runuser -u postgres -- "$@"; }
SRC=$(node -e 'import("./db/testdb.mjs").then(async t=>{await t.ensureTemplate();console.log((await t.cloneDb("bk")).name)})')
DST="t_restore_$(head -c4 /dev/urandom | od -An -tx1 | tr -d ' \n')"
trap 'node -e "import(\"./db/testdb.mjs\").then(t=>Promise.all([t.dropDb(\"$SRC\"),t.dropDb(\"$DST\")]))"' EXIT
ISOLATION_DB=$SRC node --test --test-reporter=dot apps/api/dist/test/isolation.test.js >/dev/null
DUMP=$(runuser -u postgres -- mktemp /tmp/restore-smoke.XXXX.dump)
s=$(date +%s%3N); asp $PGB/pg_dump -h $SOCK -U postgres -Fc -f "$DUMP" "$SRC"; dump_ms=$(( $(date +%s%3N)-s ))
asp $PGB/createdb -h $SOCK -U postgres -O test_provisioner "$DST"
s=$(date +%s%3N); asp $PGB/pg_restore -h $SOCK -U postgres -d "$DST" --exit-on-error "$DUMP"; restore_ms=$(( $(date +%s%3N)-s ))
q() { asp $PGB/psql -h $SOCK -U postgres -qAt -d "$1" -c "$2"; }
C="select (select count(*) from _spine_probe.accounts)||'/'||(select count(*) from _spine_probe.notes)||'/'||(select count(*) from public.schema_migrations)"
echo "{\"source\":\"$SRC\",\"restored\":\"$DST\",\"dump_bytes\":$(stat -c %s "$DUMP"),\"dump_ms\":$dump_ms,\"restore_ms\":$restore_ms,\"rows_accounts_notes_ledger_source\":\"$(q "$SRC" "$C")\",\"rows_restored\":\"$(q "$DST" "$C")\"}"
rm -f "$DUMP"
node db/lint.mjs db "$DST" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const r=JSON.parse(s);console.log(JSON.stringify({restored_lint_ok:r.ok,inventory:r.inventory}));process.exit(r.ok?0:1)})'
ISOLATION_DB=$DST node --test apps/api/dist/test/isolation.test.js 2>&1 | grep -E '"evidence":"H"|^ℹ (pass|fail)'
echo "restore-smoke: OK"
