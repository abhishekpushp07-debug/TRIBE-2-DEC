# P003 Requirement: Database spine (roles, forced RLS, pool discipline, migrations)

- **Phase version:** try-P003
- **Overall goal:** build the PostgreSQL spine every feature stands on:
  - roles with no bypass;
  - an RLS convention that is enabled, forced and denies by default;
  - an actor and session epoch bound transaction-locally;
  - a pool that forgets identity between requests;
  - migrations that go up, down and up with written rollbacks;
  - lints for names, types and FK indexes;
  - the append-only helper;
  - a disposable database per test;
  - query diagnostics.
- **Sources:**
  - ED03 Engineering p027–031 (Postgres skill);
  - V3 Engineering p006 (database isolation) and Step 04 (p944, the pool-of-one rehearsal).
- **Context:** pockets `../phases/P003.md`; rules `../README.md`; P002 report `../P002/report.md`.
- **No business tables.** Only spine fixtures (`_spine_probe_*`) used by the tests, removed from the production migration chain or kept as test-only migrations.

## Functional requirements
- REQ-1201 [always] The system shall run the API as `app_user` and the worker as `app_worker`, neither of them superuser, BYPASSRLS or the owner of any protected table.
- REQ-1202 [always] The system shall apply migrations only as `owner_migrator`.
- REQ-1203 [unwanted] If a migration has no paired rollback file, then the system shall refuse to run the chain and name the file.
- REQ-1204 [event] When the chain runs up, down and up on a copy with seeded rows, the system shall end with a schema identical to the first up (empty schema diff) and the seeded rows of untouched tables intact.
- REQ-1205 [unwanted] If a migration file's checksum changes after it was applied, then the system shall refuse to run and name the file.
- REQ-1206 [always] The system shall bind the actor id and session epoch with transaction-local `set_config(..., true)` inside the request transaction, never at session level.
- REQ-1207 [unwanted] If the context value is absent, empty or malformed, then the system shall return zero protected rows (deny by default).
- REQ-1208 [unwanted] If a caller supplies an arbitrary identity string, then the system shall refuse it before any SQL runs. Only server-validated session values bind identity.
- REQ-1209 [event] When a pool of one connection alternates requests from account A and account B through commit, rollback and a thrown exception, the system shall show each request only its own rows, and a context-free request zero rows.
- REQ-1210 [unwanted] If a forged actor id is bound, then the system shall return zero rows, fail writes, and not reveal whether the target row exists.
- REQ-1211 [unwanted] If the session epoch is older than the account's current epoch, then the system shall deny the read at query time.
- REQ-1212 [unwanted] If an insert or update would create a row owned by another actor, then the system shall refuse it through WITH CHECK.
- REQ-1213 [event] When the policy inventory runs, the system shall list every protected relation with `relrowsecurity` and `relforcerowsecurity` both true, and fail if any is missing.
- REQ-1214 [always] The system shall enforce the naming and type conventions by lint: uuid ids, timestamptz, bigint paise with a currency column, text states with CHECK, and snake_case.
- REQ-1215 [unwanted] If a foreign-key column has no index, then the system shall make `make verify` fail and name the column.
- REQ-1216 [event] When an app role attempts UPDATE or DELETE on an append-only table, the system shall refuse it.
- REQ-1217 [always] The system shall add constraints to large tables with the NOT VALID then VALIDATE pattern (a documented helper with a test).
- REQ-1218 [unwanted] If an outbound network adapter is called while a database transaction is open, then the system shall throw (guard test).
- REQ-1219 [always] The system shall keep `pg_stat_statements` enabled, with a slow-query report script.
- REQ-1220 [event] When a test requests a database, the system shall provide a disposable clone from a migrated template and drop it afterwards.
- REQ-1221 [event] When the restore smoke runs, the system shall dump and restore into a spare database and pass the isolation suite against it.
- REQ-1222 [always] The system shall keep the P002 behaviour unchanged: health 200, contract `[]`, legacy counts identical, the legacy diff only in `backend/server.py`.

## Quality requirements
```
Q-1201  Tag: Isolation.CrossAccount
        Scale: rows of another account returned across the isolation suite
        Meter: pool-of-one + forged + expired + context-free suites, 1000 alternations
        Must: 0   Plan: 0
Q-1202  Tag: Isolation.Inventory
        Scale: protected relations without enabled+forced RLS
        Meter: policy inventory query
        Must: 0   Plan: 0
Q-1203  Tag: Migrations.Reversible
        Scale: non-empty schema diffs after up-down-up
        Meter: rehearsal script
        Must: 0   Plan: 0
Q-1204  Tag: Tests.DisposableDb.Speed
        Scale: ms to provide a disposable migrated database
        Meter: 20 runs, median
        Must: <= 1500 ms   Plan: <= 400 ms (estimate)
Q-1205  Tag: Context.Overhead
        Scale: added p95 ms per request for transaction + set_config binding
        Meter: in-pod load, 1000 requests
        Must: <= 5 ms   Plan: <= 2 ms (estimate)
```
