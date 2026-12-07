#!/usr/bin/env bash
# P001 (REQ-1005..1007, JRN-1005): an idempotent PostgreSQL bootstrap for the preview pod.
#
# Why it exists (measured in P001): the pod's root filesystem is not persistent. Packages installed with apt and the
# `postgres` OS user can be gone after a pod restart, and nothing starts PostgreSQL on boot. /app is persistent, so the
# data directory lives in /app/.pgdata (git-ignored).
#
# Each run, in order (every step is a no-op when it is already true):
#   1. install postgresql-15 from bookworm apt if the server binary is missing
#   2. make sure the data dir is owned by the current `postgres` uid (a reinstall can change the uid)
#   3. initdb once (scram-sha-256, UTF8, C collation), listening on 127.0.0.1 only
#   4. start the server if it is not running (unix socket inside the data dir; nothing in /var/run)
#   5. wait until it accepts connections
#   6. create the dev login role and database once; the generated password is written to $PGAPP_ENV (mode 600, git-ignored)
#      and never printed
# Usage:  sudo bash /app/scripts/pg-bootstrap.sh          (exit 0 when PostgreSQL is up)
#         sudo bash /app/scripts/pg-bootstrap.sh stop     (clean stop, for restart tests)
set -euo pipefail
PGVER=15
PGBIN=/usr/lib/postgresql/$PGVER/bin
PGDATA=${PGDATA:-/app/.pgdata}
PGPORT=${PGPORT:-5432}
PGSOCK=$PGDATA/run
PGAPP_ENV=${PGAPP_ENV:-/app/.pgdata-app.env}
APP_ROLE=${APP_ROLE:-tribe_dev}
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

# 1. binaries
if [ ! -x "$PGBIN/postgres" ]; then
  log "installing postgresql-$PGVER (apt)"
  apt-get update -qq
  DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "postgresql-$PGVER" "postgresql-client-$PGVER" >/dev/null
else
  log "binaries present ($("$PGBIN/postgres" --version))"
fi

# 2. the postgres OS user (postgresql-common normally makes it; a partial reset can leave the packages without it)
if ! id postgres >/dev/null 2>&1; then
  log "creating the postgres system user"
  adduser --system --group --home /var/lib/postgresql --shell /bin/bash --quiet postgres
fi
# data dir ownership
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
EOF
else
  log "data dir already initialised (PG_VERSION $(cat "$PGDATA/PG_VERSION"))"
fi
as_pg mkdir -p "$PGSOCK"

# 4. start if needed (a stale postmaster.pid from a killed pod is handled by pg_ctl itself)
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
psql_pg() { as_pg "$PGBIN/psql" -h "$PGSOCK" -p "$PGPORT" -U postgres -v ON_ERROR_STOP=1 -qAt "$@"; }
if [ "$(psql_pg -c "select 1 from pg_roles where rolname='$APP_ROLE'")" != "1" ]; then
  log "creating role $APP_ROLE (password written to $PGAPP_ENV)"
  PW=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 28)
  psql_pg -c "create role $APP_ROLE login password '$PW' nosuperuser nocreaterole nocreatedb"
  umask 077
  printf 'DATABASE_URL=postgresql://%s:%s@127.0.0.1:%s/%s\n' "$APP_ROLE" "$PW" "$PGPORT" "$APP_DB" >"$PGAPP_ENV"
  unset PW
fi
if [ "$(psql_pg -c "select 1 from pg_database where datname='$APP_DB'")" != "1" ]; then
  log "creating database $APP_DB"
  psql_pg -c "create database $APP_DB owner $APP_ROLE"
fi
[ -f "$PGAPP_ENV" ] || { log "role exists but $PGAPP_ENV is missing; reset the role password by hand"; exit 3; }
log "ok"
