#!/usr/bin/env bash
# P003 S (REQ-1219, ED03 p031): the slowest and the most frequent statements from pg_stat_statements, as JSON.
#   bash scripts/slow-query-report.sh [limit=10] [database=tribe_dev]
# Statement text is pg_stat_statements' normalised form ($1, $2 …), so no parameter values are printed. Run it before
# each release gate (G23). `select pg_stat_statements_reset()` (as postgres) starts a new window.
set -euo pipefail
N=${1:-10}; DB=${2:-tribe_dev}
if [[ ! $N =~ ^[1-9][0-9]*$ ]]; then
  echo "slow-query-report: expected a positive integer limit" >&2
  exit 2
fi
exec bash "$(dirname "$0")/pg-local.sh" psql -d "$DB" -qAt -v ON_ERROR_STOP=1 -c "
with s as (select pg_get_userbyid(userid) as role, calls, round(total_exec_time::numeric, 2) total_ms, round(mean_exec_time::numeric, 3) mean_ms,
                  round(max_exec_time::numeric, 3) max_ms, rows, left(regexp_replace(query, '\s+', ' ', 'g'), 160) query from pg_stat_statements
                  where dbid = (select oid from pg_database where datname = current_database()))
select json_build_object(
  'extension', exists (select 1 from pg_extension where extname = 'pg_stat_statements'),
  'database', current_database(),
  'slowest', (select coalesce(json_agg(x), '[]') from (select * from s order by mean_ms desc limit $N) x),
  'most_frequent', (select coalesce(json_agg(x), '[]') from (select * from s order by calls desc limit $N) x))"
