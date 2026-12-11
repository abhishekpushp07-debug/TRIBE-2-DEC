#!/usr/bin/env bash
# P001 (REQ-1005..1007, JRN-1005), P001-A.E (D-201): the idempotent PostgreSQL 18 bootstrap for the session.
#
# It installs nothing: scripts/pg-install.sh installs 18 once per new container, and `make testdb` runs both. The data dir is
# .pgdata/ in the main checkout's root (git-ignored), shared by its worktrees, and the env file is .pgdata-app.env beside the
# data dir, so PGDATA moves both. The postgres user must reach the data dir's parent (it cannot reach the scratch folder).
# Service starts are refused here, so pg_ctl starts and stops the server.
#
# Each run, in order (every step is a no-op when it is already true):
#   1. check that the 18 server binary is there (else exit 1, naming scripts/pg-install.sh)
#   2. make sure the postgres user exists, can reach the data dir, and owns it (a reinstall can change the uid)
#   3. initdb once (scram-sha-256, UTF8, C collation), listening on 127.0.0.1 only
#   4. start the server if it is not running (unix socket inside the data dir; nothing in /var/run)
#   5. wait until it accepts connections
#   6. create the roles and the database once; generated passwords are written to $PGAPP_ENV (mode 600, git-ignored)
#      and never printed
# Usage:  sudo bash scripts/pg-bootstrap.sh          (exit 0 when PostgreSQL is up)
#         sudo bash scripts/pg-bootstrap.sh stop     (clean stop, for restart tests)
set -euo pipefail
PGBIN=${PGBIN:-/usr/lib/postgresql/18/bin}
PGDATA=${PGDATA:-$(dirname "$(git -C "$(dirname "$0")" rev-parse --path-format=absolute --git-common-dir)")/.pgdata}
PGPORT=${PGPORT:-5432}
PGSOCK=$PGDATA/run
PGAPP_ENV=${PGAPP_ENV:-$(dirname "$PGDATA")/.pgdata-app.env}
APP_DB=${APP_DB:-tribe_dev}
log() { echo "pg-bootstrap: $*"; }
as_pg() { runuser -u postgres -- "$@"; }

if [ "${1:-}" = "stop" ]; then
  if [ -x "$PGBIN/pg_ctl" ] && as_pg "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
    as_pg "$PGBIN/pg_ctl" -D "$PGDATA" -m fast -w stop >/dev/null && log "stopped"
  else
    log "not running"
  fi
  exit 0
fi

# 1. binaries (installed by scripts/pg-install.sh, never here)
if [ ! -x "$PGBIN/postgres" ]; then
  echo "pg-bootstrap: no PostgreSQL server in $PGBIN; run: sudo bash scripts/pg-install.sh" >&2
  exit 1
fi
log "binaries present ($("$PGBIN/postgres" --version))"

# 2. the postgres OS user (postgresql-common normally makes it; a partial reset can leave the packages without it)
if ! id postgres >/dev/null 2>&1; then
  log "creating the postgres system user"
  adduser --system --group --home /var/lib/postgresql --shell /bin/bash --quiet postgres
fi
# data dir: reachable by the postgres user, and owned by it
if ! runuser -u postgres -- test -x "$(dirname "$PGDATA")"; then
  echo "pg-bootstrap: the postgres user cannot reach $(dirname "$PGDATA"); set PGDATA to a folder it can reach" >&2
  exit 1
fi
mkdir -p "$PGDATA"
if [ "$(stat -c %u "$PGDATA")" != "$(id -u postgres)" ]; then
  log "fixing data dir owner to the current postgres uid"
  chown -R postgres:postgres "$PGDATA"
fi
chmod 700 "$PGDATA"

# 3. initdb once
if [ ! -f "$PGDATA/PG_VERSION" ]; then
  log "initdb (first run)"
  as_pg "$PGBIN/initdb" -D "$PGDATA" -U postgres --auth-local=peer --auth-host=scram-sha-256 -E UTF8 --locale=C >/dev/null
  cat >>"$PGDATA/postgresql.conf" <<EOF
# --- pg-bootstrap (P001) ---
listen_addresses = '127.0.0.1'
port = $PGPORT
unix_socket_directories = '$PGSOCK'
password_encryption = scram-sha-256
shared_buffers = 128MB
max_connections = 50
logging_collector = off
shared_preload_libraries = 'pg_stat_statements'
pg_stat_statements.track = all
EOF
else
  log "data dir already initialised (PG_VERSION $(cat "$PGDATA/PG_VERSION"))"
fi
if ! grep -q "^shared_preload_libraries = 'pg_stat_statements'" "$PGDATA/postgresql.conf"; then
  log "enabling pg_stat_statements (P003 S)"
  printf "shared_preload_libraries = 'pg_stat_statements'\npg_stat_statements.track = all\n" >> "$PGDATA/postgresql.conf"
  as_pg "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1 && as_pg "$PGBIN/pg_ctl" -D "$PGDATA" -m fast -w restart -l "$PGDATA/server.log" >/dev/null
fi
as_pg mkdir -p "$PGSOCK"

# 4. start if needed (a stale postmaster.pid after a kill is handled by pg_ctl and postgres)
if as_pg "$PGBIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1; then
  log "already running"
else
  log "starting"
  as_pg "$PGBIN/pg_ctl" -D "$PGDATA" -l "$PGDATA/server.log" -w -t 60 start >/dev/null
fi

# 5. ready
for _ in $(seq 1 60); do
  "$PGBIN/pg_isready" -q -h 127.0.0.1 -p "$PGPORT" && break
  sleep 0.5
done
"$PGBIN/pg_isready" -h 127.0.0.1 -p "$PGPORT" >/dev/null
log "ready on 127.0.0.1:$PGPORT"

# 6. dev role and database once
psql_pg() { PGOPTIONS="-c client_min_messages=warning" as_pg "$PGBIN/psql" -h "$PGSOCK" -p "$PGPORT" -U postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
# P003 roles (REQ-1201/1202). None is superuser or BYPASSRLS. owner_migrator owns the schema objects and runs DDL;
# app_user (API) and app_worker (worker) only get grants; app_guest and app_staff are reserved (no login yet).
# Passwords are generated here and written only to $PGAPP_ENV (0600, gitignored). Missing lines are regenerated.
role() { # name login? extra
  if [ "$(psql_pg -c "select 1 from pg_roles where rolname='$1'")" != "1" ]; then
    log "creating role $1"; psql_pg -c "create role $1 $2 nosuperuser nobypassrls nocreaterole nocreatedb $3"
  fi
  psql_pg -c "alter role $1 $2 nosuperuser nobypassrls nocreaterole nocreatedb $3"
}
# owner_migrator inherits only the implicit pg_database_owner (CREATE in public) and pg_read_all_stats (S).
role owner_migrator login inherit
role app_user login noinherit
role app_worker login noinherit
role app_guest nologin noinherit
role app_staff nologin noinherit
role epoch_admin nologin noinherit  # D-144: owns app.logout_everywhere only
psql_pg -c "grant epoch_admin to owner_migrator"  # so migrations can hand that function to it
role auth_admin nologin noinherit  # P007: owns the sign-in, session-lookup and revoke functions only
psql_pg -c "grant auth_admin to owner_migrator"
psql_pg -c "alter role app_user set statement_timeout = '5s'" -c "alter role app_user set idle_in_transaction_session_timeout = '10s'"
psql_pg -c "alter role app_worker set statement_timeout = '30s'" -c "alter role app_worker set idle_in_transaction_session_timeout = '30s'"
psql_pg -c "alter role owner_migrator set lock_timeout = '5s'"
if [ "$(psql_pg -c "select 1 from pg_database where datname='$APP_DB'")" != "1" ]; then
  log "creating database $APP_DB"
  psql_pg -c "create database $APP_DB owner owner_migrator"
fi
psql_pg -c "alter database $APP_DB owner to owner_migrator"
# P002's single dev role is retired: its objects move to owner_migrator (idempotent).
for legacy_role in tribe_dev; do
  if [ "$(psql_pg -c "select 1 from pg_roles where rolname='$legacy_role'")" = "1" ]; then
    for d in $(psql_pg -c "select datname from pg_database where datallowconn and datname not in ('template1','postgres')"); do
      psql_pg -d "$d" -c "reassign owned by $legacy_role to owner_migrator" -c "drop owned by $legacy_role"
    done
    [ "$(psql_pg -c "select 1 from pg_database where datname='tribe_test'")" = "1" ] && psql_pg -c "drop database tribe_test with (force)"
    psql_pg -c "drop role $legacy_role" && log "retired role $legacy_role"
  fi
done
psql_pg -d "$APP_DB" -c "create extension if not exists pg_stat_statements"
psql_pg -d "$APP_DB" -c "grant pg_read_all_stats to owner_migrator"
want="PG_MIGRATOR_URL PG_APP_USER_URL PG_APP_WORKER_URL"
have=$( [ -f "$PGAPP_ENV" ] && cut -d= -f1 "$PGAPP_ENV" | tr '\n' ' ' || true)
missing=0; for k in $want; do case " $have " in *" $k "*) ;; *) missing=1;; esac; done
if [ $missing = 1 ]; then
  log "writing role credentials to $PGAPP_ENV"
  umask 077; tmp=$(mktemp)
  grep -E '^PG_TEST_' "$PGAPP_ENV" 2>/dev/null > "$tmp" || true
  for pair in owner_migrator:PG_MIGRATOR_URL app_user:PG_APP_USER_URL app_worker:PG_APP_WORKER_URL; do
    r=${pair%%:*}; k=${pair##*:}
    PW=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 28)
    psql_pg -c "alter role $r password '$PW'"
    printf '%s=postgresql://%s:%s@127.0.0.1:%s/%s\n' "$k" "$r" "$PW" "$PGPORT" "$APP_DB" >> "$tmp"
  done
  unset PW; mv "$tmp" "$PGAPP_ENV"; chmod 600 "$PGAPP_ENV"
fi
log "ok"
