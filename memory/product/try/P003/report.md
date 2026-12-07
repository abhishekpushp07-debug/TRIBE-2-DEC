# P003 close report: database spine (roles, forced RLS, pool discipline, migrations) (2026-12-07)

**A. Scope restated.** Spine only. The production chain adds `0002_spine` (schema `app`, the context parsers, the append-only helper, the worker's grants on the platform queue) and **no business tables**. The only protected tables are the TEST-ONLY `_spine_probe` fixtures in `db/test-migrations/` (9xxx), applied only with `migrate up --with-test` to test templates and clones, never to the preview database `tribe_dev`.

## Pockets
| Pocket | Status | Evidence (`evidence/`) |
|---|---|---|
| B roles | ✅ `owner_migrator` (DDL; INHERIT only for PG15's `pg_database_owner`), `app_user`, `app_worker`, `app_guest`/`app_staff` (NOLOGIN). None superuser or BYPASSRLS; runtime roles own nothing. P002's `tribe_dev` role is retired (its objects reassigned). API = app_user, worker = app_worker (pg_stat_activity). Role timeouts: app_user 5 s statement / 10 s idle-in-tx. | `roles-and-owners.txt`, `cutover.txt`, `restart-tests.txt` |
| C runner | ✅ `NNNN_name.sql` + `.down.sql` pairs, sha256 ledger, owner_migrator only, advisory lock. Refuses: a missing or orphan rollback, an edited applied file, duplicate numbers, an out-of-order pending migration, an applied migration whose file is gone. | `red-spine.log`, `green-spine.log`, `red/green-iter31-fixes.log` |
| D up/down/up | ✅ `db/rehearse.mjs`: empty → up all → seed through app roles → down 1 + up (seeded rows intact) → down all (= empty) → up (= first up). A planted rollback that forgets a table fails with the diff. | `make-verify-app.log` |
| E transaction-local context | ✅ `set_config(…, true)` inside BEGIN in `apps/api/src/db.ts`; after COMMIT the same connection carries nothing (test). | `green-isolation.log` |
| F resolver | ✅ `resolveContext` accepts exactly `{actorId: uuid, sessionEpoch: positive int}`; `withActor` refuses any context it did not mint before taking a connection (0 connects, test). | same |
| G RLS convention | ✅ ENABLE + FORCE, USING + WITH CHECK, `(select app.actor_id())` sub-selects. Plan shows `InitPlan 1/2` with loops = 1 and `notes_owner_id_idx`. Malformed or empty context gives 0 rows, not an error. | `green-isolation.log` (evidence T) |
| H pool of one | ✅ 1000 alternations A/B over commit, rollback and exception: **0 foreign rows**, 0 context-free rows, **one backend pid** throughout. The tester's independent raw-pg check: same. | `green-isolation.log` (evidence H) |
| I forged actor | ✅ 0 rows; update/delete affect 0 rows for an existing and a missing id alike; insert refused. | same |
| J expired epoch | ✅ the old epoch reads nothing once the account's epoch moves (see V-30). | same |
| K WITH CHECK | ✅ insert for another owner and moving a row to another owner are refused. | same |
| L policy inventory | ✅ every relation outside the explicit not-protected list (platform queue, heartbeats, ledger) must be enabled, forced, have a policy, have WITH CHECK on write policies, and no always-true policy. | `lint-clean.json`, `lint-preview-db.txt` |
| M naming and types | ✅ catalog lint: snake_case, uuid ids (one allowance: `platform.jobs.id`, queue order), timestamptz, bigint paise + text currency, text states with CHECK. | `green-spine.log` |
| N FK index | ✅ every FK needs a valid, non-partial index with the FK columns leading; `make verify` runs it. | same |
| O append-only | ✅ `app.make_append_only(regclass)`; UPDATE, DELETE (and TRUNCATE) refused for app_user; the helper removes an earlier grant. | same |
| P NOT VALID → VALIDATE | ✅ `db/sql-helpers.mjs` + test (new rows checked at once, VALIDATE fails until old rows are fixed). | same |
| Q lock order | ✅ `db/LOCK-ORDER.md` (class, batch, enrolment, order) + `lint.mjs lock-order` in `make verify`. | same |
| R no network in a transaction | ✅ `outbound()` throws inside `withActor`/`withoutActor`; allowed after commit, even when scheduled inside. | `green-isolation.log` |
| S pg_stat_statements | ✅ preloaded by the bootstrap; `scripts/slow-query-report.sh` (normalised SQL only, one database). | `green-spine.log` |
| T EXPLAIN helper | ✅ `explainAnalyze()` runs EXPLAIN (ANALYZE, BUFFERS) on the app_user connection. | evidence T |
| U disposable DB | ✅ `db/testdb.mjs`: a migrated template keyed by the migration-file hash; each test file clones and drops. | `q1204-q1205.txt` |
| V backup/restore smoke | ✅ `make restore-smoke`: dump 29 KB in 52 ms, restore in 97 ms, row counts equal, lint passes on the restore, isolation 0 foreign rows there. | `restore-smoke.txt` |
| W converge | ✅ added: the P002 tests moved to clones; P001's leftover `public.p001_spike` dropped from `tribe_dev`; the tester's 7 minor findings fixed (runner order/duplicates/deleted files, partial-index and always-true-policy lints, guard after commit, report scoped to one database, helper input checks). | `red/green-iter31-fixes.log` |
| X evidence | ✅ this folder | |
| Y tester | ✅ iteration 31: all JRN-1201..1213 pass, independently | `/app/test_reports/iteration_31.json` |
| Z close | ✅ commit + STATUS | |

**RED honesty.** B, G and O already passed on their first run: the role bootstrap and the SQL for policies and grants were written before those tests. They were then shown to fail on planted breakage (`lint` tests, the always-true policy test). Every other pocket has a RED log with the intended assertion failing.

## Quality requirements (measured)
| Q | Must | Measured | Verdict |
|---|---|---|---|
| Q-1201 foreign rows across the isolation suite | 0 | 0 (1000 alternations + forged + expired + context-free; also on the restored copy and in the tester's own check) | Pass |
| Q-1202 protected relations without enabled+forced | 0 | 0 (clone: 3 of 3; `tribe_dev`: none protected yet) | Pass |
| Q-1203 non-empty diffs after up/down/up | 0 | 0 | Pass |
| Q-1204 ms to a disposable migrated DB (20 runs, median) | ≤ 1500 | **29 ms** (28–33) | Pass (plan ≤ 400) |
| Q-1205 added p95 per request for BEGIN + set_config + COMMIT (1000 each) | ≤ 5 ms | **0.33 ms** at concurrency 1, **0.90 ms** at 50 | Pass (plan ≤ 2) |

**P002 unchanged** (`p002-unchanged.txt`): preview health 200 with correlation id, 404 problem, OpenAPI 3.1, contract `[]`, legacy counts 2 / 26 / `6e3b993a38c88c80`, legacy diff only `backend/server.py`. Restart tests re-run (`restart-tests.txt`): backend restart, kill -9 API and PostgreSQL stop each back to 200 in ≤ 2.2 s (3 trials each). Bootstrap from zero on a scratch data dir: 2.4 s, idempotent re-run 0.4 s (`bootstrap-from-zero.txt`). `make verify`: 52/52, clean (`make-verify-app.log`, fresh copy `make-verify-fresh-copy.log`).
