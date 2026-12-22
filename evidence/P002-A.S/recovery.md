# P002-A.S · A lost database and the next health request

From the repo root, use Node 24 and an unprivileged account. Build the API
with `node_modules/.bin/tsc -b apps/api`. Set PGBIN to the local PostgreSQL
18 bin directory if it differs from /usr/lib/postgresql/18/bin. Run
`node scripts/p002/recovery.ts` separately from the default suite.

The recorded run used Node 24.22.3, PostgreSQL 18.7 and one API process.
There was no worker, test probe or remote address. The data directory,
socket and database were private to the tool. The ordinary app role had
no superuser or bypass privileges. Ambient PGDATA, PGPORT and DATABASE_URL
were set to unused values. No previously running cluster was stopped.

Three cycles produced a 200, a DB_UNAVAILABLE 503 with a five-second retry
and matching correlation ID, and a fresh 200. The process exited with
code 0 after SIGTERM. The list of temporary cluster directories was the
same before and after. Durations in [the trace](recovery.log) start before
pg_ctl starts the server and include its wait and the first successful
request. These values are local observations, not service objectives.

The offline cases use synthetic replies to catch stale success, unrelated
503s, bad retry and correlation values, a missing response, a bad baseline
and false recovery. They also check restoration following probe failure.
The first attempt to select the cases included two unrelated known-red
entries. The final scoped run used the empty list and ran only these cases.
Setup needed the PostgreSQL 18 sample config and the matching libpq.
No external outage, failover, forced process kill or in-flight write was
rehearsed. Independent review is pending.
