#!/usr/bin/env bash
# Local development only. Match pg-bootstrap.sh across linked worktrees (D-201, D-223).
set -euo pipefail
case ${1:-} in
psql | pg_dump | pg_restore) tool=$1 ;;
*)
  echo "usage: pg-local.sh {psql|pg_dump|pg_restore} [args...]" >&2
  exit 2
  ;;
esac
shift

if [[ -z ${PGDATA:-} ]]; then
  common=$(git -C "$(dirname "$0")" rev-parse --path-format=absolute --git-common-dir)
  PGDATA=$(dirname "$common")/.pgdata
fi
PGBIN=${PGBIN:-/usr/lib/postgresql/18/bin}
exec runuser -u postgres -- "$PGBIN/$tool" -h "$PGDATA/run" -p "${PGPORT:-5432}" -U postgres "$@"
