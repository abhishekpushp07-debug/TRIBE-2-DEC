# P001-A.R · Managed PostgreSQL on DigitalOcean: host facts

Phase P001-A (Build), pocket R, a doc pocket (D-167), re-aimed by D-195 (register :713, :721; `reports/P001-A.md:27`); level L3
(D-226): one agent, one Opus review. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:72` (a Supabase sheet in
Mumbai, which D-195 re-aims). Version 1, 13 Dec 2026. Changes a screen: no

## Restatement

The database is DigitalOcean Managed PostgreSQL in Bangalore with row-level security (`docs/CLAUDE-DETAIL.md:245`; D-190, register
:631), at PostgreSQL 18 chosen by name (D-201, :903; `OWNER-ACTIONS.md:54`). The owner creates the database and its roles from
ready-to-sign steps (D-190 :635; CLAUDE-DETAIL.md:239): the role model of `scripts/pg-bootstrap.sh` without `app_worker`, one login
`app_user` besides `owner_migrator` (D-181 :464). A PRE_DEPLOY job migrates as `owner_migrator`, the API runs as `app_user` (:240),
and the app spec wires the connection strings (:241). The expected monthly cost goes into `OWNER-ACTIONS.md` before the owner starts
(:242), and R reads the sizes first (D-221, register :1176). D-195's proof: "what the managed host allows and limits; which files
mismatch" (`reports/P001-A.md:27`).
R answers, from DigitalOcean's own docs, each read once with link and read date, Bangalore (BLR1) first: what the host offers,
allows and limits for versions, sizes and cost, connections, roles, extensions, reach and safety; and which repository files claim
what a documented fact contradicts. R writes a register entry only if a fact forces a decision (D-195 :721). R opens no account,
uses no key, calls no DigitalOcean API, spends nothing and writes no code (CLAUDE.md:104; Rule 86).

**A person can:** see the database's monthly cost before signing (the owner, OA-08); write OA-08's database steps and the database
block of `.do/app.yaml` from documented facts (the pocket that writes them); know whether the host gives pg_stat_statements (P003-A.S,
`plan/04-builders-P001-P004.md:118`: "host support comes from P001-A.R"); re-run every quote (a reviewer).

No restatement for the owner: D-195 asks one of M to Q only (:724). The cost line carries its own Hinglish text at the fold, as
OA-08 does (`OWNER-ACTIONS.md:91`) [inferred].

## What the repository assumes (measured at 4ed1a81; R checks each row against the docs)

| # | Assumption | Where |
|---|---|---|
| 1 | Major 18 in BLR1, chosen by name; read 9 Dec 2026: new clusters 15 to 18 (Standard), 16 to 18 (Advanced), default 18 | `OWNER-ACTIONS.md:54`; D-201 :899, :903-904 |
| 2 | Roles, each `nosuperuser nobypassrls nocreaterole nocreatedb`: `owner_migrator` login inherit; `app_user`, `app_worker` login noinherit; `app_guest`, `app_staff`, `epoch_admin`, `auth_admin` nologin | `scripts/pg-bootstrap.sh:115-130`, :132 |
| 3 | Memberships granted by the admin: `epoch_admin` and `auth_admin` to `owner_migrator`; `pg_read_all_stats` to `owner_migrator` | :131, :133, :143 |
| 4 | Per-role settings by `ALTER ROLE ... SET`: statement and idle-in-transaction timeouts, `lock_timeout` | :134-136 |
| 5 | The app database created with, or handed to, owner `owner_migrator` | :139, :141 |
| 6 | pg_stat_statements preloaded with `track = all` and created in the app database | :78-79, :142 |
| 7 | No `CREATE EXTENSION` in any migration; 10 keys default to the built-in `gen_random_uuid()` | `db/migrations/0003_command_spine.sql:35` and nine more |
| 8 | Row security enabled and forced on 12 tables | `0003_command_spine.sql:21`, :45, :99, :127, :153; `0005_accounts.sql:88-93`; `0006_a02_effects.sql:28` |
| 9 | SECURITY DEFINER functions owned by NOLOGIN roles; `owner_migrator` runs `ALTER FUNCTION ... OWNER TO epoch_admin` | `0003_command_spine.sql:65`, :76-78; `0005_accounts.sql:4`, :140 |
| 10 | Grants to `app_worker`, the role CLAUDE-DETAIL.md:239 drops (a repository difference, not a host fact) | `0002_spine.sql:7`, :31-33; `0003_command_spine.sql:12`, :51 |
| 11 | The row-security context is transaction-local, `set_config(..., true)` | `apps/api/src/db.ts:48`; `apps/api/src/commands.ts:74`; `apps/worker/src/outbox.ts:32` |
| 12 | The migration run holds a session-level advisory lock | `db/migrate.mjs:55`, :59 |
| 13 | Client pools: API 10, worker 3, ops 1 (the worker goes, D-195 :707) | `apps/api/src/db.ts:6`; `apps/worker/src/main.ts:12`; `apps/worker/src/ops.ts:9` |
| 14 | `.do/app.yaml` does not exist yet; D-190 says it holds the database in Bangalore | `ls` at 4ed1a81; D-190 :628, :631 |

**Answer format (as P001-A.N's table):** each fact is a quote with its `evidence/P001-A.R/sources.txt` line, the page's link, the
read date and the page's own "Last verified" date where it shows one, labelled documented; a number derived from quotes is labelled
inferred and shows its sum; a repository fact is measured with file:line (D-195 labels, :725). Where a fact differs by region, BLR1's
is the answer. "Not documented" means unknown: a later pocket checks it on the live cluster, and it is never read as "allowed".

## Requirements

- **R1. Versions.** Is PostgreSQL 18 offered for a new Managed PostgreSQL cluster in BLR1 (D-201 rests on it; row 1 is a read of
  9 Dec, read again); the default major; which minor a new cluster gets and how minors are applied (automatic, in the maintenance
  window, or on request); how a major upgrade runs (in place, downtime, undo, backups) and 18's end-of-availability date.
  *Success:* each a quote or "not documented" with the pages searched; if 18 is not offered in BLR1, D-201 reopens at the fold.
- **R2. Sizes and cost.** The node plans (vCPU, memory, disk, price a month), Standard against Advanced, standby nodes and their
  price, extra storage and its price, and whether backups or traffic cost more. The database's part of the expected monthly cost for
  `OWNER-ACTIONS.md`: line 1, the smallest plan that runs 18 in BLR1, for the preview; line 2, the plan with one standby. Documented
  prices only. *Success:* every price has its line, link and read date; each sum shows its terms and is labelled inferred.
- **R3. Connections.** The connection limit for each plan of R2, and how many are reserved; the connection pool's modes (transaction,
  session, statement), its size limit and the user it connects as; what the docs say a mode breaks (SET, prepared statements,
  advisory locks, `set_config`). Transaction mode should keep row 11's transaction-local context [inferred; say what the docs say];
  rows 4 and 12 are the ones to check. *Success:* R2's two plans' limits against row 13's API pool of 10 plus the migration job's one
  connection [inferred]; each mode fact quoted or "not documented".
- **R4. Roles and privileges.** What the admin user DigitalOcean creates may and may not do: superuser, CREATEROLE, CREATEDB,
  BYPASSRLS, REPLICATION; creating a role with NOBYPASSRLS or NOLOGIN (row 2); granting memberships, `pg_read_all_stats` included
  (row 3); `ALTER ROLE ... SET` (row 4); a database owned by another role (row 5); `ALTER FUNCTION ... OWNER TO` (row 9); event
  triggers. Users made in the control panel against users made in SQL. Whether the role model can be made as written. What an app
  spec's database block creates for a production cluster (a user, a database, their privileges) and whether it creates the cluster
  or only attaches one. *Success:* each of rows 2 to 5 and 9 is "allowed", "not allowed" or "not documented" with its quote.
- **R5. Extensions.** The supported list for 18 against the migrations' (none, row 7) and the plan's: pg_stat_statements (row 6;
  P003-A.S), btree_gist (D-201 :894) and any other a plan file names (grep at T003). Whether pg_stat_statements is on by default,
  whether its `track` and `shared_preload_libraries` can be set, and who may read every user's statistics. *Success:* as R4.
- **R6. Reach.** TLS required or optional, and the CA certificate; trusted sources and how an App Platform app is added as one; VPC
  between App Platform and the cluster in BLR1; public and private hosts; the connection values an app spec binds for a database
  (copied exactly) and which user they carry. *Success:* each a quote or "not documented".
- **R7. Safety.** Backups (how often, kept how long, their cost); the point-in-time restore window and what a restore makes (a new
  cluster or in place); forks; the maintenance window (who sets it, how long, what it restarts); what a standby changes at failover.
  *Success:* as R6.
- **R8. Mismatches.** One table: file:line, its claim, the documented fact with its `sources.txt` line, and the pocket that fixes it,
  for every repository file whose claim differs from a documented fact. Candidates to check: rows 2 to 6 against R4 and R5;
  `OWNER-ACTIONS.md:87` ("two database logins", against row 2's NOLOGIN roles and row 3); `OWNER-ACTIONS.md:88` ("the database's
  price is shown before you confirm", against CLAUDE-DETAIL.md:242); D-190's `scripts/pg-bootstrap.sh:114-122` (register :624), now
  :115-136 [measured]; rows 11 to 13 against R3; `plan/04-builders-P001-P004.md:118` against R5. R edits no other file, except at
  the fold: R's section of at most 5 lines and row R in `reports/P001-A.md`, a report line of at most 160 characters (D-177), the
  `HANDOFF.md` line, the cost lines under `OWNER-ACTIONS.md:54`, and a register entry (D-228 or the next free id) only if a fact
  forces a decision (D-195 :721). *Success:* every row has both citations and a named pocket; the texts are exact for the fold;
  `bash scripts/secret-scan.sh specs/P001-A.R evidence/P001-A.R` is clean.

## Out of scope and must not

No account, key, control-panel visit, DigitalOcean API call or spend; no code, no `.do/app.yaml`, no change to
`scripts/pg-bootstrap.sh`, the migrations or `OWNER-ACTIONS.md` before the fold (Rule 86). Measured facts on a live cluster
(`select version()`, D-201 :903; load, P084) wait for the owner's cluster and the pocket that first connects to it. The owner's
steps for OA-08 are the pocket that writes them; R gives it facts, not steps. Pages other than DigitalOcean's own are not sources.

## Tests

None: a doc pocket (CLAUDE.md section 4; D-167).

## How success is measured

A reviewer re-runs `evidence/P001-A.R/sources.txt` and gets the same quotes, except where a page changed after the read date; every
question of R1 to R7 has a quote or "not documented" with the pages searched; every row of the assumptions table is matched,
contradicted or not documented; R8's table names a pocket per mismatch; the cost lines follow from quoted prices.

## Assumptions

Docs as read at T002; a later read wins. The default admin user's name and privileges are DigitalOcean's, read, not guessed. Prices
are list prices in US dollars without tax, as the pricing page writes them. The preview needs one cluster; production sizing waits
for measured load (P084).

## Open questions (each with a default, Rule 14)

- **Q1. How do the API and the migration job connect?** A: both straight to the cluster, no DigitalOcean pool, until a measured
  need (the API keeps its own pool of 10, row 13; the migration's session lock, row 12, needs a session); B: the API through a pool
  in transaction mode, the migration job straight; C: both through a pool in session mode. Default A, if R3's limit for line 1 leaves
  room for 10 plus 1; else B [inferred].
- **Q2. If R4 finds a part of the role model the admin user cannot make?** A: R8 records the gap and the nearest allowed form for
  the pocket that writes OA-08's steps; a register entry only if `app_user` would bypass row security or `owner_migrator` could not
  own the schema (the facts that force a decision, D-195 :721); B: a register entry for any gap; C: drop the failing part. Default A.
- **Q3. Who creates the cluster?** A: the owner, in the control panel, at 18 in BLR1 by name (`OWNER-ACTIONS.md:54`), and the app
  spec's database block attaches it as a production cluster; B: the app spec's block creates it; C: the owner with doctl. Default A,
  unless R4 shows the block creates a production cluster at a named major and region [inferred].
- **The head's rulings (13 Dec 2026):** each question takes its default: Q1 A, turning to B if R3's limit for the smallest plan
  leaves no room for 10 plus 1; Q2 A; Q3 A, unless R4 shows what the default names. The brief's "P002-A.S" was a slip: the
  pocket that turns on pg_stat_statements is P003-A.S, as this spec says.
