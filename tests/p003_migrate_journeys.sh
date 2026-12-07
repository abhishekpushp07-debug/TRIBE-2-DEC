#!/usr/bin/env bash
# P003 JRN-1202 / JRN-1204: planted migration chains on COPIES (MIGRATE_DIRS) against disposable empty DBs. Never touches db/migrations.
set -uo pipefail
cd /app
P="runuser -u postgres -- /usr/lib/postgresql/15/bin/psql -h /app/.pgdata/run -U postgres -qAt"
TMP=$(mktemp -d); mkdir -p $TMP/m $TMP/t
cp db/migrations/* $TMP/m/; cp db/test-migrations/* $TMP/t/
mkempty() { node -e 'import("/app/db/testdb.mjs").then(async t=>{const d=await t.emptyDb("x");console.log(d.name)})'; }
murl() { node -e 'import("/app/db/testdb.mjs").then(t=>console.log(t.urls(process.argv[1])[process.argv[2]]))' "$1" "$2"; }

echo "== JRN-1202: missing rollback file"
E1=$(mkempty); U1=$(murl $E1 migrator)
echo "create table _spine_probe.x_probe (id uuid primary key);" > $TMP/m/0003_x.sql
MIGRATE_DIRS=$TMP/m:$TMP/t DATABASE_URL=$U1 node db/migrate.mjs up; echo "exit=$?"
echo "tables in $E1 (user schemas):"; $P -d $E1 -c "select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname not in ('pg_catalog','information_schema','pg_toast') and c.relkind='r'"
echo "schemas:"; $P -d $E1 -c "select string_agg(nspname,',') from pg_namespace where nspname not like 'pg_%' and nspname<>'information_schema'"
echo "-- orphan .down only"
rm $TMP/m/0003_x.sql; echo "select 1;" > $TMP/m/0003_y.down.sql
MIGRATE_DIRS=$TMP/m:$TMP/t DATABASE_URL=$U1 node db/migrate.mjs up; echo "exit=$?"
rm $TMP/m/0003_y.down.sql
echo "-- app_user cannot run migrations"
MIGRATE_DIRS=$TMP/m:$TMP/t DATABASE_URL=$(murl $E1 app_user) node db/migrate.mjs up; echo "exit=$?"
echo "-- app_worker cannot run migrations"
MIGRATE_DIRS=$TMP/m:$TMP/t DATABASE_URL=$(murl $E1 app_worker) node db/migrate.mjs status; echo "exit=$?"

echo "== JRN-1204: checksum refusal after editing an applied migration"
MIGRATE_DIRS=$TMP/m:$TMP/t DATABASE_URL=$U1 node db/migrate.mjs up; echo "exit=$?"
MIGRATE_DIRS=$TMP/m:$TMP/t DATABASE_URL=$U1 node db/migrate.mjs up; echo "idempotent rerun exit=$?"
echo "-- comment added" >> $TMP/m/0002_spine.sql
MIGRATE_DIRS=$TMP/m:$TMP/t DATABASE_URL=$U1 node db/migrate.mjs up; echo "exit=$?"
cp db/migrations/0002_spine.sql $TMP/m/
echo "-- edit .down" >> $TMP/t/9001_spine_probe.down.sql
MIGRATE_DIRS=$TMP/m:$TMP/t DATABASE_URL=$U1 node db/migrate.mjs down; echo "down with edited .down exit=$?"
cp db/test-migrations/9001_spine_probe.down.sql $TMP/t/
echo "-- failing migration is atomic"
printf "create table _spine_probe.half (id uuid primary key);\nselect 1/0;\n" > $TMP/t/9003_bad.sql; echo "drop table _spine_probe.half;" > $TMP/t/9003_bad.down.sql
MIGRATE_DIRS=$TMP/m:$TMP/t DATABASE_URL=$U1 node db/migrate.mjs up; echo "exit=$?"
$P -d $E1 -c "select to_regclass('_spine_probe.half') is null as half_absent, (select count(*) from public.schema_migrations where version='9003_bad') ledger_rows"
echo "-- status"
rm $TMP/t/9003_bad*; MIGRATE_DIRS=$TMP/m:$TMP/t DATABASE_URL=$U1 node db/migrate.mjs status
node -e 'import("/app/db/testdb.mjs").then(t=>t.dropDb(process.argv[1]))' $E1
rm -rf $TMP
echo DONE
