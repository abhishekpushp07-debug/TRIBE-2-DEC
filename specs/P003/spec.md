# P003 · Local database tools

## A.D and A.S · PostgreSQL 18 (REQ-1204, REQ-1219)

An engineer can run the migration rehearsal and read the slow-query report on
the same disposable development cluster that the bootstrap prepared.

- R1. Use PostgreSQL 18 tools, the socket in the main checkout's .pgdata/run
  from every worktree, and port 5432 by default. Respect PGBIN, PGDATA and
  PGPORT, including spaces in directories. Refuse unknown tool names.
- R2. Rehearse up, down and up with real seed data. Match schema and row counts,
  detect a broken rollback, and drop the disposable database even on failure.
- R3. Report the slowest and most frequent queries from pg_stat_statements.
  Keep the default row limit of 10 and accept a positive decimal limit only.
  A bad limit fails before the client runs.

## A.U · Disposable test database configuration (D-223)

- R4. Use PGAPP_ENV first, then the file beside PGDATA, otherwise the main
  checkout's .pgdata-app.env. Test with inert marker files in a linked worktree.
  Keep the current role set pending the worker retirement.

Deployment, migrations themselves and production roles are outside this stage. The runtime uses no local administrator command.

## Tests

In scripts/test/p003-local.test.mjs

- R1: local tools use the main checkout from a linked worktree
- R1: local tools forward overrides and arguments without splitting them
- R1: local tools refuse an unknown command
- R3: slow query limits are positive decimal integers
- R3: the report uses the configured cluster and database
- R4: disposable databases resolve the shared configuration and both overrides

In db/test/spine.test.mjs

- R2: D rehearsal: up, down, up on a seeded database gives empty schema diffs and intact seeded rows
- R2: D rehearsal: a rollback that forgets an object fails with the diff
- R3: S pg_stat_statements is on and the slow-query report prints the top statements
