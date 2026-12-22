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

## A.N · Foreign key indexes (REQ-1215)

- R8. Every column in a composite foreign key must be a leading search key
  of the same valid, non-partial index, in any order. PostgreSQL stores
  INCLUDE columns as payload. These cannot fill a missing search key.
  Report the full relation, column list and constraint name on failure.
  Additional index keys and payload after a complete prefix are allowed.

In db/test/spine.test.mjs

- R8: N lint: INCLUDE cannot complete a composite foreign key but reversed leading keys can
- R8: N lint: a foreign key without an index fails and names the column
- R8: N lint: a partial or invalid index does not count as covering a foreign key
- R8: L/M/N lint: the clean chain passes and the inventory lists every protected relation as enabled and forced

## A.M · Timestamp precision (REQ-1214)

- R9. Reject a timestamp without a time zone even on a column whose name does
  not end in _at. Accept timestamptz columns at every PostgreSQL precision,
  including names ending in _at. A different type on an _at column still
  fails. Name the relation, column and actual type, preserving precision in
  the error. A corrected schema passes.

In db/test/spine.test.mjs

- R9: M lint: timestamp precision preserves the time zone requirement
- R9: M lint: wrong types and names fail and are named
- R9: L/M/N lint: the clean chain passes and the inventory lists every protected relation as enabled and forced

## A.T · Query plans under the app role (Build Guide P003 T)

- R10. Keep EXPLAIN ANALYZE outside the runtime adapter. Use the same
  app_user connection as the test, with the caller's transaction-local
  identity and bound parameters. Only run on a disposable test database.
  Refuse a different role or a non-test name before executing a statement.
  The plan must report actual rows, policy subplans and shared buffer counts.
  Save only aggregate diagnostics. Plans can include literal user identifiers.

In apps/api/test/isolation.test.ts

- R10: T EXPLAIN (ANALYZE, BUFFERS) under app_user: the policy sub-selects run once (InitPlan), the plan reads buffers
- R10: T EXPLAIN is absent from the runtime adapter
- R10: T EXPLAIN refuses the wrong role or database before running the statement

## A.P · Staged constraints (REQ-1217)

- R11. Preserve the two separate NOT VALID and VALIDATE statements. A table
  on either side may have a schema prefix. A constraint name, the local
  foreign key column and the referenced column must be simple snake_case
  identifiers. Accept exactly one referenced column for the one local
  column. Leave the optional space before its opening parenthesis intact.
  Invalid input must fail before returning SQL.

In db/test/constraints.test.mjs

- R11: P CHECK only permits a schema prefix on the table
- R11: P foreign keys keep schema prefixes on tables only
- R11: P one local column requires one referenced column

In db/test/spine.test.mjs

- R11: P NOT VALID then VALIDATE: the constraint is added without checking old rows, VALIDATE then fails until they are fixed

## A.L · Missing policy inventory entries (REQ-1213)

- R12. The policy audit must fail by name when a required protected table
  is absent. A different schema, a view or an extra table cannot satisfy
  that requirement. Require the current application tables even when the
  migration ledger is absent and flag the missing ledger. Expect test tables
  only for their applied fixture migrations. Continue checking every other
  discovered table for its own row policies.

In db/test/spine.test.mjs

- R12: L inventory: renamed schemas and a substitute view cannot stand in for protected tables
- R12: L inventory: an empty database fails but the production chain needs no test tables
- R12: L inventory: a fixture rollback removes only its own requirement
- R12: L/M/N lint: the clean chain passes and the inventory lists every protected relation as enabled and forced
- R12: L lint: a protected table without FORCE fails and is named

## A.O · Append-only history audit (REQ-1216)

- R13. A later migration must not silently restore an application role's
  ability to update, delete or truncate an append-only table. Check effective
  table and column permissions for the app roles on the audit log, recovery
  history and events fixture when present. Name the table, role and operation
  for every violation. An inherited PUBLIC permission counts. Preserve normal
  read and insert permissions and the existing checks on other tables.

In db/test/spine.test.mjs

- R13: O history: later table and column grants fail until the helper revokes them
- R13: O history: a PUBLIC grant counts for each application role
- R13: O append-only: app_user cannot UPDATE or DELETE an append-only table, and the helper removes an earlier grant

## A.D · Seeded data integrity (REQ-1204)

- R14. An unchanged row count cannot prove intact data. Compare each seeded
  account, note and job by its complete stored values across the newest
  rollback and reapply. Table order and physical row order are irrelevant.
  Keep the actor-level note counts. A difference must fail the rehearsal
  and name the changed tables without printing row contents or identifiers.

In db/test/rehearsal.test.mjs

- R14: D seed data: an unchanged rollback preserves every seeded table
- R14: D seed data: a rollback that alters values without changing counts fails

## A.U · Disposable benchmark inputs (REQ-1220, Q-1204)

- R15. With no argument use 20 clone timings. For a custom count allow
  positive decimal whole numbers representable exactly as safe integers.
  Reject missing digits, fractions, signs and non-finite values with a
  fixed usage message and exit 2 before loading any cluster settings or
  preparing a template. The typed caller must be able to provision an
  empty test database without implicit JavaScript types.

In scripts/test/p003-bench.test.mjs

- R15 — disposable benchmark defaults to twenty and allows exact counts
- R15 — disposable benchmark rejects invalid counts before database setup

## A.O · Protect an existing history table (REQ-1216, C-063, D-234)

- R16. A migration owner can protect a populated table by its regclass.
  Remove update, delete and truncate grants for the four application
  roles and PUBLIC, including column updates. Preserve reads, inserts,
  existing rows and permissions on unrelated tables. Repetition is safe.
  Confirm each refusal using the real application connection.
- R17. Use the invoker's rights and a fixed catalogue path. Only the
  migration owner can call the helper. Apply it to audit and recovery
  history at upgrade. Preserve the prior routine outside application
  access solely for rollback. Restoring the previous schema must never
  restore a removed write grant or change recorded data. Reapply cleanly.

In db/test/history.test.mjs

- R16 — O protection keeps reads and appends and denies changes to recorded rows
- R16 — O protection removes PUBLIC and app column rights on the exact table
- R17 — O upgrade protects both histories and limits the invoker routine
- R17 — O rollback restores the previous routine without reopening writes

## A.B · Provision roles on a fresh installation (C-063, C-068)

- R18. Only app_user signs in for requests. A separate owner_migrator
  login runs migrations. Both start without a password. No new role
  may bypass policies, be superuser, replicate, create databases or
  roles, or inherit privileges by default. Keep auth_admin as a non-login owner
  and reserve epoch_admin, app_worker, app_guest and app_staff as
  non-login roles for the historical migration chain. Never install a
  test provisioner. Only the migrator may explicitly assume the two
  administrative roles. The migrator must inherit auth_admin rights
  for existing function DDL. It may not inherit epoch_admin rights.
  Neither membership allows delegation.
- R19. Reject a name collision atomically. Existing roles keep their
  attributes. On a new database the API cannot perform schema DDL,
  own tables or assume migration or administrator roles. Migrations
  can create tables. No commands are run against existing clusters.

In db/test/roles.test.mjs

- R18, R19 — B fresh cluster limits login, membership and DDL to each role
- R19 — B a reserved name collision rolls back the entire installation

## A.G · Mandatory account isolation (C-063, REQ-1207, 1210 to 1212)

**Owner restatement** — Ek hi phone par doosra account kholne par
pichhle account ki jaankari nahin dikhegi. Purana session ya galat
pehchaan dene par database koi private record nahin dega.

- R20. Even alongside permissive grants, enable and force row security
  for accounts, sessions, recovery requests and the authoritative
  epochs. Restrict the API role. With a valid transaction-local actor
  and current epoch it can see only its own records. Read the actor
  once per statement through an uncorrelated subquery.
- R21. Without context or with a malformed, unknown or stale identity,
  return no records. Only a lowercase hyphenated UUID and the exact positive
  decimal epoch are valid. Reject even a huge number without a cast
  error. Forget the context at the transaction boundary.
- R22. Never let the API create or change its own authoritative epoch.
  A valid caller can open a recovery request for itself. A forged
  actor cannot write or distinguish an existing row by its update
  count. Reject a change of owner via INSERT or UPDATE.
- R23. Preserve data, grants and earlier policies on down and up again.
  The actual predecessor already enables and forces all four tables.
  Keep those flags. Confirm sign-in, revocation and a second account on
  the numbered chain. The server remains responsible for validating
  identity before binding it. No installation on an existing service.

In db/test/row-guard.test.mjs

- R20 — G mandatory account scope survives a permissive policy and a shared connection
- R20 — G all four tables force row security with a statement-level owner lookup
- R21 — G missing malformed unknown and expired settings read nothing
- R22 — G an API caller cannot manufacture or change an epoch
- R22 — G recovery writes require a live owner and reveal no other row
- R23 — G reverting only the new policies preserves the predecessor and its rows

## A.G · Worker test accounts after the new epoch boundary

- R24. Keep the original 50-job barrier and expired-key checks running
  on disposable databases without giving app_user the right to create
  an epoch. Use a synthetic account and the existing sign-in operation.
  Consume only that fixture's queued account creation event. Keep the
  worker's login test-only under D-235. No worker runtime change.

In apps/worker/test/outbox.test.ts and worker.test.ts

- R24 — J two workers claim at the same moment (barrier, distinct transaction ids) and never share a job
- R24 — D-146 the running worker sweeps expired keys on its schedule (audited), never a live one
- R24 — D-146 expired idempotency keys are swept in audited batches; unexpired keys are untouchable by the worker
- R24 — D-146 ops CLI: sweep-keys removes expired keys now and reports batches and rows

## A.E and A.H · Confirm committed work (REQ-1206, REQ-1209, Q-1201)

- R25. After a callback catches an SQL error, PostgreSQL can answer
  COMMIT with ROLLBACK. Never return the callback's success value
  in this case. Reject with TransactionRolledBack and the fixed
  message "transaction did not commit". Preserve the caller's own
  error and the normal return value, including undefined. Cover both
  authenticated and context-free requests. Never retry a callback.
- R26. Verify 1,000 alternating transactions on a single connection
  against two real test accounts. Include commits, planned rollbacks,
  errors consumed by the callback and requests without an identity.
  Every bound read sees exactly the caller. No context-free read sees
  a row. Reuse one backend. Never print user data.

In apps/api/test/isolation.test.ts

- R25 — E a rejected recovery write cannot be reported as saved
- R25 — E a context-free callback cannot suppress a database rollback
- R26 — H real accounts stay isolated after commits and caught or thrown failures

## A.F · Resolve the checked session record (REQ-1206)

- R27. A server-side lookup hands over exactly two own enumerable data
  fields on a plain record. Require a lowercase UUID and a positive safe
  integer epoch. Accept a frozen record or a record without a prototype.
  Refuse extra keys, accessors, proxies and class instances without
  executing their properties. Do not reflect input in an error.
- R28. Return a frozen copy. A structurally equal copy held by the caller
  cannot take a pool connection. The session lookup remains responsible
  for establishing identity before resolution. A valid shape alone does
  not prove sign-in.

In db/test/context.test.mjs

- R27: F exact session records contain no hidden or extra identity fields
- R27: F resolving a session never invokes getters or proxy handlers
- R27: F only plain records with two visible data fields are accepted
- R27, R28: F session snapshots preserve valid values and reject reconstructed identities

## A.U · Disposable database without a worker login (REQ-1220, D-181, D-235)

- R29. Creating a test database must require no worker credential.
  Keep the separate migration, API and local test administration
  connections. Access to an unavailable worker connection must fail
  explicitly before opening a client.
- R30. A legacy worker can use its own configured PostgreSQL connection.
  Reject a malformed value, a different login or a query parameter
  overriding that role. An error must never include the connection
  string. Preserve other connection options and the requested clone.

In db/test/worker-url.test.mjs

- R29: U a fresh test installation does not require a worker login
- R30: U legacy worker tests require a dedicated connection without leaking its value
- R30: U only the worker role can supply a legacy connection
- R30: U refuse an unrelated URL protocol
- R30: U legacy clones retain the worker role and connection options
- R30: U connection options cannot select a second worker identity

## A.D and A.B · Exercise historical grants without a login (D-181, D-235)

- R31. Keep the historical job in the migration rehearsal. Insert it as
  app_worker within one transaction on the local rehearsal clone. A role
  error must fail the rehearsal. Up, down and up again still detects a
  changed job even when the total number of jobs stays the same.
- R32. On a fresh installation, verify that the worker cannot log in.
  Legacy login fixtures still use their dedicated role. Neither
  installation makes a runtime role an owner, superuser or bypass role.
  Count setup, revoke and recovery events with a read-only transaction as
  app_worker. Return only the three test counts. Leave login rights,
  memberships and table grants unchanged.

In db/test/spine.test.mjs

- R31: D rehearsal: up, down, up on a seeded database gives empty schema diffs and intact seeded rows
- R32: B roles: no privileged runtimes and only the configured logins

In db/test/accounts.test.mjs

- R32: F sign-in: one account per (issuer, subject) even under a race, one account.created; same email at another issuer is never merged
- R32: F revoke: other devices lose access at once through the D-144 epoch; the calling device keeps its session; session.revoked is emitted
- R32: G row security: an account sees only its own account, sessions and recovery requests; a forged epoch sees zero rows

## A.C · Explicit migration commands (REQ-1202, REQ-1203, REQ-1205)

- R33. Reject an unknown command or option, a repeated flag, surplus
  arguments, or a count on a command other than down. Require any explicit
  rollback count to be a positive safe base-ten integer in digits. Exit 2
  with fixed usage guidance before inspecting migration files or opening a
  database. Do not echo the caller's arguments.
- R34. Keep the defaults of status and one rollback. Allow --with-test
  once in any position. Leave the previous connection checks and numbered
  migration history in place.

In db/test/migration-options.test.mjs

- R33: C migration command refuses unsupported operations and surplus inputs
- R33: C migration rollback accepts no fractional or unbounded counts
- R34: C migration command preserves valid commands and test flag positions
- R34: C rejected rollback preserves the complete ledger and valid counts are exact
