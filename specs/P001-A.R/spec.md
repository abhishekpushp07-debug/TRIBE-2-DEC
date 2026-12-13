# P001-A.R · Managed PostgreSQL on DigitalOcean: host facts

Phase P001-A (Build), pocket R, a doc pocket (D-167), re-aimed by D-195 (register :713, :721; `reports/P001-A.md:27`); level L3
(D-226): one agent, one Opus review. Guide source: `memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:72` (a Supabase sheet in
Mumbai, which D-195 re-aims). Version 2, 13 Dec 2026 (T007: the review's nine findings fixed). Changes a screen: no

## Restatement

The database is DigitalOcean Managed PostgreSQL in Bangalore with row-level security (`docs/CLAUDE-DETAIL.md:245`; D-190, register
:631), at PostgreSQL 18 chosen by name (D-201, :903; `OWNER-ACTIONS.md:54`). The owner creates the database and its roles from
ready-to-sign steps (D-190 :635; CLAUDE-DETAIL.md:239): the role model of `scripts/pg-bootstrap.sh` without `app_worker`, one login
`app_user` besides `owner_migrator` (D-181 :464). A PRE_DEPLOY job migrates as `owner_migrator`, the API runs as `app_user` (:240),
and the app spec wires the connection strings (:241). The expected monthly cost goes into `OWNER-ACTIONS.md` before the owner starts
(:242), and R reads the sizes first (D-221, register :1176). D-195's proof: "what the managed host allows and limits; which files
mismatch" (`reports/P001-A.md:27`).
R answers, from DigitalOcean's own docs, each read once with link and read date, Bangalore (BLR1) first: what the host offers, allows
and limits for versions, sizes and cost, connections, roles, extensions, reach and safety; and which repository files claim what a
documented fact contradicts.

**A person can:** see the database's monthly cost before signing (the owner, OA-08); write OA-08's database steps and the database
block of `.do/app.yaml` from documented facts (P002-A.Q, the head's ruling in R8); know whether the host gives pg_stat_statements
(P003-A.S, `plan/04-builders-P001-P004.md:118`: "host support comes from P001-A.R"); re-run every quote (a reviewer).

No restatement for the owner: D-195 asks one of M to Q only (:724). The cost line carries its own Hinglish text at the fold, as
OA-08 does (`OWNER-ACTIONS.md:91`) [inferred].

## What the repository assumes (measured at 4ed1a81; answered at T003)

| # | Assumption | Where | Answer (T003; `:n` here is a line of `evidence/P001-A.R/sources.txt`) |
|---|---|---|---|
| 1 | Major 18 in BLR1, chosen by name; read 9 Dec 2026: new clusters 15 to 18 (Standard), 16 to 18 (Advanced), default 18 | `OWNER-ACTIONS.md:54`; D-201 :899, :903-904 | **Matched**: PostgreSQL is available in BLR1 (:20); Standard v15 to v18 and Advanced v16 to v18, both default v18 (:27, :29, :58); the version pages name no region [inferred] |
| 2 | Roles, each `nosuperuser nobypassrls nocreaterole nocreatedb`: `owner_migrator` login inherit; `app_user`, `app_worker` login noinherit; `app_guest`, `app_staff`, `epoch_admin`, `auth_admin` nologin | `scripts/pg-bootstrap.sh:115-130`, :132 | **Matched** on Standard Edition [inferred]: in its `\du` (:188) doadmin has Create role and no Superuser (:179), the superusers being `_dodb` and `postgres` (:181, :186; users cannot access superuser, :41), and a role made with these NO attributes asks for none it lacks; Advanced: not documented, its list holding "different system roles" (:188); the re-assert by ALTER ROLE (`scripts/pg-bootstrap.sh:122`) is in R8 |
| 3 | Memberships granted by the admin: `epoch_admin` and `auth_admin` to `owner_migrator`; `pg_read_all_stats` to `owner_migrator` | :131, :133, :143 | **Matched** on Standard Edition: pg_read_all_stats is granted as doadmin, cluster-wide (:183), in the Standard Edition PMM section (:190); the two memberships follow from Create role (:179) [inferred]; Advanced: not documented |
| 4 | Per-role settings by `ALTER ROLE ... SET`: statement and idle-in-transaction timeouts, `lock_timeout` | :134-136 | **Not documented**: no `ALTER ROLE ... SET` on the privileges page (:196) |
| 5 | The app database created with, or handed to, owner `owner_migrator` | :139, :141 | **Not documented**: doadmin has Create DB (:179) and full access to every database it creates (:175); a database given to another role was not read |
| 6 | pg_stat_statements preloaded with `track = all` and created in the app database | :78-79, :142 | **Not documented** for the preload and `track` (:226, :252, :254); pg_stat_statements is listed for 18 Standard (:229), where doadmin creates it in each monitored database (:190, :192), and Pre-installed on Advanced (:240); in R8 |
| 7 | No `CREATE EXTENSION` in any migration; 10 keys default to the built-in `gen_random_uuid()` | `db/migrations/0003_command_spine.sql:35` and nine more | **Matched** [inferred]: no migration creates an extension, so the 18 list (:224-235) binds none; `gen_random_uuid()` is built in (D-201 :894) |
| 8 | Row security enabled and forced on 12 tables | `0003_command_spine.sql:21`, :45, :99, :127, :153; `0005_accounts.sql:88-93`; `0006_a02_effects.sql:28` | **Matched** [inferred]: row security binds `owner_migrator` and `app_user`, neither BYPASSRLS (R4); doadmin skips it (:179) |
| 9 | SECURITY DEFINER functions owned by NOLOGIN roles; `owner_migrator` runs `ALTER FUNCTION ... OWNER TO epoch_admin` | `0003_command_spine.sql:65`, :76-78; `0005_accounts.sql:4`, :140 | **Not documented**: no line on SECURITY DEFINER or `ALTER FUNCTION ... OWNER TO`; it needs only row 3's memberships [inferred] |
| 10 | Grants to `app_worker`, the role CLAUDE-DETAIL.md:239 drops (a repository difference, not a host fact) | `0002_spine.sql:7`, :31-33; `0003_command_spine.sql:12`, :51 | **Not documented**: no host fact applies; inside the repository CLAUDE-DETAIL.md:239 drops `app_worker` [measured]; in R8 |
| 11 | The row-security context is transaction-local, `set_config(..., true)` | `apps/api/src/db.ts:48`; `apps/api/src/commands.ts:74`; `apps/worker/src/outbox.ts:32` | **Not documented**: SET or `set_config` under a pool mode not found (:159); a transaction-local value lives no longer than the one transaction transaction mode lends (:149) [inferred]; Q1 A uses no pool |
| 12 | The migration run holds a session-level advisory lock | `db/migrate.mjs:55`, :59 | **Matched**: advisory locks are a session feature (:151); Q1 A connects direct, so the lock holds [inferred] |
| 13 | Client pools: API 10, worker 3, ops 1 (the worker goes, D-195 :707) | `apps/api/src/db.ts:6`; `apps/worker/src/main.ts:12`; `apps/worker/src/ops.ts:9` | **Matched** [inferred]: the 1 GiB plan gives 22 (:37), 25 less 3 reserved (:145); API 10 plus migration 1 = 11; with the worker's 3 and ops' 1, 15; a deploy overlapping the old and new API pools with the migration, 10 + 10 + 1 = 21 |
| 14 | `.do/app.yaml` does not exist yet; D-190 says it holds the database in Bangalore | `ls` at 4ed1a81; D-190 :628, :631 | **Matched** [inferred]: a production database block names an existing cluster, `cluster_name` being "required for production databases" (:216); a `blr` app reaches `blr1` VPCs (:309) |

**Answer format (as P001-A.N's table):** each fact is a quote with its `evidence/P001-A.R/sources.txt` line, the page's link, the
read date and the page's own "Last verified" date where it shows one, labelled documented; a number derived from quotes is labelled
inferred and shows its sum; a repository fact is measured with file:line (D-195 labels, :725). Where a fact differs by region, BLR1's
is the answer. "Not documented" means unknown: a later pocket checks it on the live cluster, and it is never read as "allowed".

## Answers (T003: documented from `evidence/P001-A.R/sources.txt`, read 13 Dec 2026, unless labelled)

Each `:n` here is a line of that file. Pages' "Last verified" dates: regional availability 4 Dec 2026 (:16); limits 18 Nov (:25);
create 8 Dec (:56); version support 29 Oct (:63); major upgrade 12 Nov (:72); pricing in the docs 30 Sep (:84); standby nodes 18 Nov
(:99); resize 7 Dec (:108); connection pools 18 Nov (:143); users and databases 26 Oct (:163); user privileges 26 Oct (:173); App
Platform databases 4 Dec (:201); app spec 5 Nov (:214); extensions 6 Oct (:222); reconfigure 4 Dec (:246); connect 18 Nov (:258);
secure 4 Dec (:269); App Platform variables 6 Nov (:283); App Platform VPC 27 Nov (:305); restore 4 Dec (:317); fork 5 Dec (:331);
updates 6 Nov (:339); the pricing page on www.digitalocean.com shows none (:115).

- **R1. Versions.** PostgreSQL is available in BLR1 (:18, :20). New Standard Edition clusters take v15 to v18 and default to v18 (:27,
  :58); Advanced takes v16 to v18 and defaults to v18 (:29, :58). The version pages name no region, so 18 is offered in BLR1
  [inferred] and D-201 stands. A new cluster gets "the latest supported minor release within a major version" (:60); how minors are
  applied: not documented (:353), beyond R7's maintenance updates. A major upgrade runs in place on the primary, with downtime longer
  than a maintenance update (:74); fork and test it first (:76); there is no undo once it starts (:78), and past backups no longer
  serve PITR (:80). 18 on Standard: end of availability 7 May 2030, end of life 7 Nov 2030 (:67); on Advanced none announced (:69).
  End of availability is the date after which no new cluster can be made at the version (:65), so `OWNER-ACTIONS.md:54`'s "upgrade by
  7 May 2030" is the earlier of the two dates and not contradicted; what end of life means was not read [inferred].
- **R2. Sizes and cost.** Standard plans on the pricing page (its table without JavaScript, :120): 1 GiB, 1 vCPU, 10 to 30 GiB,
  $15.15 a month (:122); 2 GiB, 1 vCPU, 30 to 60 GiB, $30.45 (:124); 4 GiB, 2 vCPUs, 60 to 120 GiB, $60.90 (:126); 8 GiB, 4 vCPUs,
  140 to 280 GiB, $122.10 (:128). The page's own plan data (JSON inside the page) gives the terms: the 1 GiB node $13 a month, disk 10
  to 30 GiB, no standby (:132); the 2 GiB node $24, disk 30 to 60 GiB, standby 1 or 2 (:134); storage $0.215 per GiB a month on
  Standard and $0.115 on Advanced, for a primary and a standby alike (:139). So $15.15 = $13 + 10 x $0.215 and $30.45 = $24 + 30 x
  $0.215 [inferred]: each price counts its plan's minimum disk. The docs' pricing page says single nodes "begin at $15.00" for 1 GiB
  (:86) and high availability at $30.00 with a $30.00 standby (:88): the two pages differ by $0.15 and $0.45 [inferred]. From 15 Oct
  2026 for new accounts and 30 Nov 2026 for all, new Standard clusters cannot use plans above 4 GiB or add standby or read-only nodes
  (:31), so the 8 GiB row, :88's price and the 2 GiB row's standby are closed to a new Standard cluster [inferred]. Advanced begins
  at $130.00 a month for 8 GiB and 2 vCPUs; its standby and read-only nodes bill at the primary's rate; its added storage is $0.115
  per GiB a month (:92). The page's data agrees: plan a-g-2-8-50-dd, 8 GiB, 2 vCPUs, disk 50 to 800 GiB, standby 1 or 2, $130 a
  month for the primary and for a standby (:136). Advanced has no Shared CPU plans (:33). A cluster takes up to two standby nodes,
  one for high availability (:103), only on plans of 2 GB or more (:105, :110). Added storage on Standard is $0.215 per GiB a month
  (:90, :122), times the number of nodes (:112). The price of backups: not found on the two pricing pages read (:96, :117). Database
  traffic does not count against the bandwidth allowance (:94). Shared CPU is available in BLR1 (:22); Advanced Edition in BLR1: not
  documented (:20, :22 read the engine and Shared CPU rows only).
  - **Line 1, the preview:** Standard, 1 GiB, 1 vCPU, 10 GiB, one node, at 18 in BLR1: $15.15 a month, the pricing page's own figure
    (:122), whose terms are documented: the $13 node plus the 10 GiB minimum disk at $0.215 per GiB (:132, :139) [inferred: $13 +
    $2.15]. Backups: price not found on the two pricing pages read (:96, :117).
  - **Line 2, Advanced with one standby:** about $271.50 a month [inferred: (130 + 50 x 0.115) x 2 = 135.75 x 2]: the $130 node,
    primary and standby alike (:136, :92), each with the 50 GiB minimum disk (:136) at $0.115 per GiB (:139, :92), storage counted per
    node (:112). Advanced Edition in BLR1 is not documented (:20, :22), so this line holds only if Bangalore offers Advanced.
  - **The standby fact (:31, :92; the head's ruling, 13 Dec 2026):** no file of the repository assumes a standby (the head's grep of
    `standby`, `failover` and `high availability` outside the product memory) [measured], so it forces no decision now and R writes no
    register entry for it. P002-A.Q, which writes the launch database's steps, reads it (R8, who inherits what).
- **R3. Connections.** Backend connections by plan: 1 GiB 22, 2 GiB 47, 4 GiB 97, 8 GiB 197, 16 GiB 397 (:37); clusters give 25
  per GiB and reserve 3 for maintenance (:145), so 1 GiB gives 25 less 3 = 22 [inferred]. The table is not split by edition, so
  line 2's 8 GiB primary gives 197 [inferred]. A cluster takes 21 PgBouncer pools and up to 1,000 connections by plan (:39); a
  pool's size limit "varies based on the size of the cluster" (:155); its mode is transaction (the default), session or statement,
  fixed at creation (:147); it runs as the connecting user by default (:157). Transaction mode lends a client the pool for one
  transaction (:149); session mode is for "prepared statements, advisory locks, listen/notify" (:151); statement mode fails a query
  of several statements (:153). SET or `set_config` under a mode: not documented (:159); row 11's transaction-local values end
  with the one transaction a client holds (:149), so transaction mode keeps them [inferred]; row 4 under a pool: not documented.
  **Q1 holds at A** (the head's ruling): the smallest plan gives 22 (:37), room for the API's 10 plus the migration's 1, 11
  [inferred]; the migration's session advisory lock (`db/migrate.mjs:55`) needs session mode or a direct connection (:151), and A
  is direct. During a deploy, if the old and the new API instance overlap while the migration runs, the pools reach 10 + 10 + 1 = 21
  of 22 [inferred; how App Platform overlaps a deploy was not read]. The 4 GiB cap on new Standard clusters (:31) bounds later sizing
  at 97 connections (:37) [inferred].
- **R4. Roles and privileges.** A cluster comes with `defaultdb` and the admin user `doadmin`, which cannot be deleted (:43, :165);
  doadmin has "full access to every database you create" (:175) and, in the page's `\du` output, which "is from a PostgreSQL
  Standard Edition cluster" while "On Advanced Edition clusters, the list includes different system roles" (:188), the attributes
  "Create role, Create DB, Replication, Bypass RLS" (:179); that output lists Superuser for `_dodb` (:181) and `postgres` (:186),
  and users cannot access superuser (:41); some superuser permissions cannot be granted (:169). For Advanced Edition, doadmin's
  attributes and system roles: not documented. Event triggers: not documented (:198). A user made in the control panel gets "minimal
  permissions", and CREATEDB on Advanced (:167); its privileges are set only with psql (:177). GRANT and REVOKE do not change role
  attributes, and ALTER ROLE removes one (:194). So a role doadmin creates gets BYPASSRLS only if given that attribute [inferred
  from :167, :194; in PostgreSQL attributes do not pass through membership], and `app_user`, made NOBYPASSRLS (row 2), does not
  bypass row security. Under FORCE ROW LEVEL SECURITY the policies bind the table's owner too, and only superusers and BYPASSRLS
  roles skip them [inferred from PostgreSQL's own rules; no line says it], so `owner_migrator`, owning the tables, keeps row
  security, and doadmin skips it on every table (:179) [inferred]. Rows, on Standard Edition (Advanced: not documented): 2 allowed
  [inferred, :179], except the ALTER ROLE re-assert (R8); 3 allowed (:183, :190, :179) [inferred]; 4 not documented (:196); 5 not
  documented (Create DB, :179; a database given to another role was not read); 9 not documented. The role model can be made as
  written on Standard Edition except the re-assert [inferred]; rows 4, 5 and 9 are checked on the cluster by P002-A.Q (R8, who
  inherits what). On Advanced a control-panel `app_user` would carry CREATEDB (:167), which ALTER ROLE removes (:194). An app spec's
  database block: `production`, and `cluster_name`, "required for production databases", a new cluster being made only for a dev
  database without one (:216); `db_name` and `db_user`, "to configure" (:218); what privileges it gives: not documented. Dev
  databases carry no database creation permissions (:205); managed databases are the ones for production (:203). **Q2 holds at A**
  and no register entry: `app_user` does not bypass row security, and nothing read says `owner_migrator` cannot own the schema (row
  5 is checked on the cluster). **Q3 holds at A:** a production block attaches the owner's named cluster (:216).
- **R5. Extensions.** The 18 Standard list carries pg_stat_statements (:229), pgcrypto (:231), btree_gist (:233; D-201 :894) and
  aiven_extras (:235); not every extension in `pg_available_extensions` installs on Standard (:224). On Advanced, an extension
  marked Pre-installed is already enabled (:238); pg_stat_statements is Pre-installed (:240), pgcrypto Available (:242). The
  migrations need none (row 7); a grep of `plan/` names btree_gist only (`plan/02-decision-register.md:894`) besides
  pg_stat_statements [measured]. Whether pg_stat_statements is on by default on Standard: not documented. `shared_preload_libraries`
  was not found on the extensions or the reconfigure page (:226, :252), nor `pg_stat_statements.track` (:254); only the listed
  parameters can be edited, others through support (:250). Every user's statistics are read through pg_read_all_stats, granted as
  doadmin, cluster-wide (:183), on Standard Edition (:190; Advanced: not documented). On Standard the PMM steps have doadmin run
  `CREATE EXTENSION IF NOT EXISTS pg_stat_statements` in each database it monitors (:190, :192). The bootstrap's preload
  (`scripts/pg-bootstrap.sh:78-79`) stays not documented: a row in R8 for P003-A.S to check on the cluster (the head's ruling).
- **R6. Reach.** Connection details set the client's `sslmode` to require, which encrypts but does not verify the server (:264,
  :275); verify-ca or verify-full verifies it (:277); verify-full on Standard adds `sslrootcert` with the downloaded CA certificate
  (:266). Whether the cluster refuses a connection without TLS: not documented. The clients pass only a connection string
  (`apps/api/src/db.ts:6`, `db/migrate.mjs:50`) [measured]; whether node-postgres 8.23.1 (`apps/api/package.json:3`) then verifies
  the server was not read; if it does, DigitalOcean's CA (:266) must reach it as CA_CERT (:299) [inferred], for P001-A.V. Trusted
  sources name the resources or addresses allowed to connect (:271), an App Platform app among them (:273); attaching a database
  adds the app when trusted sources are on (:207), and then other connections are blocked (:209); up to 2,000 addresses (:49) and
  100 firewall rules (:279); no Cloud Firewalls (:53). VPC networks are regional (:51); App Platform apps reach DBaaS over a VPC
  (:307), a `blr` app reaching `blr1` VPCs (:309); with trusted sources on, the app's VPC egress private IP must be added (:311);
  idle connections through the platform's NAT gateway expire after a few minutes (:313). A cluster has a public and a private
  hostname (:260), the private one only for resources in its VPC (:262). The values an app spec binds (:285-299), exactly:
  `${use_your_database_name.HOSTNAME}`, `${use_your_database_name.PORT}`, `${use_your_database_name.USERNAME}`,
  `${use_your_database_name.PASSWORD}`, `${use_your_database_name.DATABASE}`, `${use_your_database_name.DATABASE_URL}`,
  `${use_your_database_name.DATABASE_PRIVATE_URL}`, `${use_your_database_name.CA_CERT}`; DATABASE_URL is the public string by
  default (:301), the private one only in the same VPC (:297), and DATABASE_URL reaches the app at runtime (:211). The user they
  carry is "Username for the database" (:289), the block's `db_user` [inferred, :218]; whether one app spec binds two users of one
  cluster (`owner_migrator` for the job, `app_user` for the API, CLAUDE-DETAIL.md:240-241): not documented, for the pocket that
  writes `.do/app.yaml` (P002-A.Q, `plan/04-builders-P001-P004.md:79`).
- **R7. Safety.** Backups run once a day and are kept seven days (:319), at a time DigitalOcean sets (:321); their price: not found
  on the two pricing pages read (:96, :117). Point-in-time recovery covers the last 7 days (:45), to the latest transaction or a
  chosen point (:323); a restore makes a new cluster (:325), on a new node, with standby and read-only nodes added again (:47). A
  fork is a new cluster from a point in time or the latest transaction (:333), within the same 7 days (:335). Maintenance updates
  build a new cluster with "OS-level or db_engine updates applied", replicate it and switch DNS (:341), and clients must reconnect
  (:343); they cannot be disabled, but the window can be changed or an update started by hand (:345); the window is four hours
  (:349), updates may run past it (:351), and it covers standby nodes too (:347); who sets the first window: not documented. At
  failover a standby is promoted automatically (:101); what else changes (host, DNS, reconnects): not documented.
- **R8. Mismatches.** Rows 11 to 13 fit R3 under Q1 A, and `plan/04-builders-P001-P004.md:118` waits on R5 without a claim of its
  own, so neither is a row. Nor is `OWNER-ACTIONS.md:88` ("the database's price is shown before you confirm"): a price shown at
  confirmation was not read, so no fact contradicts it and the fold leaves :88 as it is; `docs/CLAUDE-DETAIL.md:242` puts the cost in
  OWNER-ACTIONS.md before the steps [measured], which the cost lines under :54 do.

| File:line | What it says | The documented fact | Fixed by |
|---|---|---|---|
| `scripts/pg-bootstrap.sh:78-79`, :142 | pg_stat_statements preloaded with `track = all`, then created in the app database | listed for 18 Standard (:229), created per database by doadmin on Standard (:190, :192), Pre-installed on Advanced (:240); `shared_preload_libraries` and `pg_stat_statements.track` not documented (:226, :252, :254); only the listed parameters can be edited (:250) | P003-A.S, on the cluster (`plan/04-builders-P001-P004.md:118`) |
| `scripts/pg-bootstrap.sh:122` | each role re-asserted by `alter role ... nosuperuser nobypassrls nocreaterole nocreatedb` | doadmin is no superuser on Standard Edition (:41, :179, :188; Advanced not documented), and PostgreSQL lets only a superuser name the SUPERUSER attribute in ALTER ROLE [inferred]; the nearest allowed form is the CREATE ROLE of `scripts/pg-bootstrap.sh:120`, run once [inferred] | P002-A.Q |
| `OWNER-ACTIONS.md:87` | the owner creates the database "and its two database logins"; "Every step will say exactly what to click" | a user can be made in the control panel, but its privileges need psql (:177), so the role steps are SQL [inferred], with the NOLOGIN roles and memberships of rows 2 and 3; doadmin stays (:165) | P002-A.Q |
| `db/migrations/0002_spine.sql:7`, :31-33; `0003_command_spine.sql:12`, :51 | grants to `app_worker` | no host fact: `docs/CLAUDE-DETAIL.md:239` drops `app_worker` [measured; a repository difference] | P001-A.X (the removal itself is P003-A.U's hand-off, `reports/P001-A.md:134`) |
| `plan/02-decision-register.md:624` (D-190) | the role model is at `scripts/pg-bootstrap.sh:114-122` | no host fact: it is at `scripts/pg-bootstrap.sh:115-136` now [measured] | P001-A.X |

**Who inherits what (the head's rulings, 13 Dec 2026).** P001-A.V, the wiring decision, which depends on R (`reports/P001-A.md:31`,
row V), takes the connection plan (22 connections on the 1 GiB plan, :37; the deploy overlap 10 + 10 + 1 = 21 [inferred]; the
migration's session advisory lock on a direct connection, R3) and TLS (the clients pass only a connection string, so CA_CERT, :299,
is wired if node-postgres verifies the server [inferred], R6). The head's ruling (13 Dec): P002-A.Q, which writes `.do/app.yaml`,
also writes OA-08's ready-to-sign steps, since those steps create the cluster, its roles and the app from that file
(`docs/CLAUDE-DETAIL.md:238-240`). So P002-A.Q (`plan/05-builders-all.csv` row P002-A.Q, line 53: "Becomes `.do/app.yaml` (D-190,
register :1155); deploys nothing.") takes the role bootstrap rows (`scripts/pg-bootstrap.sh:120`, :122; privileges need psql, :177),
rows 4, 5 and 9 to check on the cluster (R4), the edition, size and standby facts for the launch database (R2), and the 4 GiB cap's
bound on later sizing (:31, :37): no row of `plan/05-builders-all.csv` or of the register gives the database's sizing to P084 (grep
`P084`) [measured].

Forces a decision: none. 18 is offered (R1); `app_user` does not bypass row security and nothing read stops `owner_migrator`
owning the schema (R4, Q2); the standby fact (:31) meets no file of the repository (R2). With Advanced the only way to a standby for
a new cluster (:31), still none: no file assumes a standby.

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
`scripts/pg-bootstrap.sh`, the migrations or `OWNER-ACTIONS.md` before the fold (CLAUDE.md:104; Rule 86). Measured facts on a live
cluster (`select version()`, D-201 :903; load, P084) wait for the owner's cluster and the pocket that first connects to it. The
owner's steps for OA-08 are P002-A.Q's (R8); R gives it facts, not steps. Pages other than DigitalOcean's own are not
sources.

## Tests

None: a doc pocket (CLAUDE.md section 4; D-167).

## How success is measured

A reviewer re-runs `evidence/P001-A.R/sources.txt` and gets the same quotes, except where a page changed after the read date; each
requirement's *Success* holds, and every row of the assumptions table is matched, contradicted or not documented.

## Assumptions

Docs as read at T002; a later read wins. Prices are list prices in US dollars without tax, as the pricing page writes them. The
preview needs one cluster; production sizing waits for measured load (P084, register :693); the 4 GiB cap's bound (:31) is
P002-A.Q's (R8).

## Open questions (each with a default, Rule 14)

- **Q1. How do the API and the migration job connect?** A: both straight to the cluster, no DigitalOcean pool, until a measured
  need (the API keeps its own pool of 10, row 13; the migration's session lock, row 12, needs a session); B: the API through a pool
  in transaction mode, the migration job straight; C: both through a pool in session mode. Default A, if R3's limit for line 1 leaves
  room for 10 plus 1; else B [inferred].
- **Q2. If R4 finds a part of the role model the admin user cannot make?** A: R8 records the gap and the nearest allowed form for
  the pocket that writes OA-08's steps (P002-A.Q, R8); a register entry only if `app_user` would bypass row security or
  `owner_migrator` could not own the schema (the facts that force a decision, D-195 :721); B: a register entry for any gap; C: drop
  the failing part. Default A.
- **Q3. Who creates the cluster?** A: the owner, in the control panel, at 18 in BLR1 by name (`OWNER-ACTIONS.md:54`), and the app
  spec's database block attaches it as a production cluster; B: the app spec's block creates it; C: the owner with doctl. Default A,
  unless R4 shows the block creates a production cluster at a named major and region [inferred].
- **The head's rulings (13 Dec 2026):** each question takes its default, on its own condition: Q1 A, Q2 A, Q3 A. The brief's
  "P002-A.S" was a slip for P003-A.S, the pocket that turns on pg_stat_statements.
