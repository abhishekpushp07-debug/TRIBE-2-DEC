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

## A.J · One account epoch (D-182, REQ-1211)

- R9. `app.session_epochs` is the only source of the current generation.
  Migration 0008 removes the duplicate account column. Keep the existing
  revoke signature, definer, grants, fixed search path and event. A caller
  with a live session keeps that session after revoking its siblings. Deny a
  different actor, expired session and obsolete generation. Leave B alone.
- R10. Preserve live accounts and sessions across upgrade, rollback and
  upgrade again. Restore the old column, grant, positive check, default and
  write on rollback. Restore A's actual epoch even when above 1. Refuse
  rollback if an account has no authoritative epoch.

In db/test/accounts.test.mjs

- R9 · J single epoch keeps the current session and isolates a second account
- R10 · J single epoch rolls back and upgrades again with an account at epoch two
- R10 · J single epoch refuses a rollback with a missing epoch

## A.V · Backup and restore smoke (REQ-1221)

- R5. Only accept a no-argument run. Use the shared local PostgreSQL 18 launcher.
  Seed a unique clone of the migrated test template with the isolation suite.
  Stream pg_dump's custom archive to pg_restore in a fresh spare database.
  A failure on either side stops the check.
- R6. Require matching, positive counts of probe accounts, notes and migration
  records. Run database lint and the isolation suite on the restored database.
- R7. Remove only the databases this run created. Attempt both drops on failure.
  Report success only after cleanup succeeds. Print aggregate counts only.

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

In db/test/restore.test.mjs

- R5: V smoke streams a private clone to a spare database and checks the restored data
- R5, R7: V smoke refuses caller-selected databases and leaves failed creates alone
- R6, R7: V smoke fails closed on archive, data, lint and isolation errors and cleans both databases
