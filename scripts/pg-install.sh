#!/usr/bin/env bash
# P001-A.E (D-201, D-157 consequence 5): installs PostgreSQL 18 from the PostgreSQL project's apt repository, once per new
# container, before scripts/pg-bootstrap.sh. A no-op when 18 is present. It creates no cluster and starts nothing.
# Each step stops the script when it fails. PGBIN and PGDG_SETUP exist only so that the tests can use stubs.
# Usage: sudo bash scripts/pg-install.sh
set -euo pipefail
PGBIN=${PGBIN:-/usr/lib/postgresql/18/bin}
PGDG_SETUP=${PGDG_SETUP:-/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh}
is18() { [ -x "$PGBIN/postgres" ] && "$PGBIN/postgres" --version | grep -q ' 18\.'; }

if is18; then echo "pg-install: $("$PGBIN/postgres" --version), nothing to do"; exit 0; fi
# The setup script is the image's own (read first, docs/CLAUDE-DETAIL.md:61-63): refuse it if postgresql-common changed since
# install, missing docs and man pages aside (P001-A.D's guard).
verify=$(dpkg -V postgresql-common)
changed=$(printf '%s\n' "$verify" | grep -c -v -E '^(missing +/usr/share/(doc|man)/|$)' || true)
if [ "$changed" != 0 ]; then echo "pg-install: $changed changed file(s) in postgresql-common; not running its setup script" >&2; exit 1; fi
"$PGDG_SETUP" -y
DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends postgresql-18
is18 || { echo "pg-install: no PostgreSQL 18 server in $PGBIN after the install" >&2; exit 1; }
echo "pg-install: $("$PGBIN/postgres" --version)"
