# P001-A.E · PostgreSQL comes back after stop, kill or new container (version 1)

Register lines in this spec are cited at 3f8113b, before the fold added two "Amended by D-223" lines (each later line moves down by one or two).
Phase P001-A (Build), pocket E, kept by D-195 (register :702; row E of `reports/P001-A.md`, line 15). Guide source:
`memory/product/TRIBE-BUILD-GUIDE/phases/P001.md:37`: "Restart the service and the pod-level processes. If PostgreSQL is lost,
write an idempotent bootstrap script and prove it."
Changes a screen: no. Crucial (D-208): `scripts/pg-bootstrap.sh` and `scripts/test-db.sh` are listed paths (kind 8), and the
install script fetches and runs code as root (kind 9). Every pocket of E is `[head]` or `[overview]`.

## Restatement

There is no pod (D-157, register :39; D-190, :619). Work runs on a disposable PostgreSQL inside the session
(`docs/CLAUDE-DETAIL.md:243`). D-201 (register :890-912) chose PostgreSQL 18; only 16 is installed in this container, and a reclaimed
session gets a fresh VM (register :42), so 18 must be installed once per new container. Service starts are refused here (:894), so
the server is started and stopped with `pg_ctl`.

Today `scripts/pg-bootstrap.sh` names PostgreSQL 15, installs it with apt when it is missing, and keeps its data in `/app`, which
does not exist here. `scripts/test-db.sh` names 15 and `/app` too. E makes them start 18, install nothing, and come back after each
kind of restart that normal work meets here, and adds the one script D-201 asks for, which installs 18.

**A person can:** run `make testdb` in a new container and get PostgreSQL 18 with the roles, the database and the test template,
with passwords only in the env file (anyone); stop, kill or lose the server and get it back with its data by running the bootstrap
again (anyone); re-run every proof (a reviewer).

## The five restarts, and how each is reproduced here

| kind | what normal work meets | reproduced here | data |
|---|---|---|---|
| K1 server stopped | `pg-bootstrap.sh stop`, or a stop before a test | exactly: `pg_ctl -m fast stop` through the script | kept |
| K2 postmaster killed | a crash of the postmaster | exactly: SIGKILL to the pid on line 1 of `postmaster.pid`, and the bootstrap either after the pid leaves `/proc` or at once (a zombie postmaster counts as running for `pg_ctl`; this container's PID 1 reaps it after about 1.6 s, measured in T005 and T007) | kept (crash recovery) |
| K3 the session's processes gone | every server process ends at once and nothing cleans up | exactly for the cluster: SIGSTOP, then SIGKILL, to the postmaster and every child listed in `/proc/<pid>/task/<pid>/children`; the pid file, the socket lock file and the shared memory key stay as a crash leaves them. Whether a server started in one tool call outlives that call is measured once, across two tool calls | kept |
| K5 data dir lost, env file kept | `rm -rf .pgdata` to reset, or a lost data folder | exactly: the test deletes the data dir and keeps the env file beside it (review F1) | rebuilt; every URL logs in again |
| K4 new container | the repository is a fresh clone, the disk outside it is empty, 18 is not installed | in parts: the data side exactly (a new empty data dir and no env file); missing binaries exactly (`PGBIN` names an empty folder); the install itself once for real here (the first in this container), and its logic under stubs | rebuilt: the data is disposable |

Not reproduced, and not faked:
- A real new container. It needs a reclaimed session. The first new container after the merge runs `make testdb` and records the
  time; the HANDOFF line asks for it.
- A container restart that keeps the disk. This platform gives a reclaimed session a fresh VM (register :42), so it is K4 here
  [inferred from that entry].
- A service restart: refused here (register :894).
- Ten timed installs from the image's state. After the first install the image's state is gone (the newer `postgresql-common` and
  `libpq5` stay), so a purge and reinstall is not the same run. The install's time is D's (below), and E's one run is labelled one run.

## Requirements

- **R1. One install script, `scripts/pg-install.sh` (D-201, D-157 consequence 5).**
  - When `$PGBIN/postgres` prints major 18, it exits 0 and calls neither apt nor the setup script.
  - Otherwise, in order, each step stopping the script non-zero when it fails:
    - `dpkg -V postgresql-common` names no changed file other than missing docs and man pages (D's guard, `docs/CLAUDE-DETAIL.md:61-63`);
    - `/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y` runs;
    - `apt-get install -y --no-install-recommends postgresql-18` runs;
    - `$PGBIN/postgres --version` prints major 18.
  - It creates no cluster and starts nothing. `PGBIN` (default `/usr/lib/postgresql/18/bin`) and `PGDG_SETUP` (the setup script's
    path) exist only so the tests can use stubs.
  - Success: the three E1 tests. The real run here is recorded once in `evidence/P001-A.E/pg18.txt`: time, load average, the
    packages that changed, `postgres --version`, `pg_lsclusters`, and the 16 cluster's files unchanged. A second run is a no-op.
    D measured the setup script at 10.979, 31.241 and 45.935 s in three runs, and inferred about 13 to 51 s for a whole install
    (register :895, :911). E cites those numbers and does not repeat them.
- **R2. The bootstrap starts 18 and installs nothing.**
  - `scripts/pg-bootstrap.sh` runs `/usr/lib/postgresql/18/bin`. `PGBIN` overrides it for the tests.
  - With no 18 server binary, it exits non-zero, names `scripts/pg-install.sh`, and calls no apt.
  - The data dir and the env file default to `.pgdata/` and `.pgdata-app.env` in the main checkout's root, found from git's common
    directory, so every worktree shares them. The env file sits beside the data dir, so `PGDATA` places both. Both are git-ignored (`.gitignore:108-109`). The postgres user can reach the main
    checkout and cannot reach the scratch folder (`evidence/P001-A.D/postgres.txt`, R2). So the bootstrap first checks
    `runuser -u postgres -- test -x` on the data dir's parent, and exits non-zero naming `PGDATA` when the check fails.
  - It keeps today's settings: 127.0.0.1 only, scram-sha-256, pg_stat_statements. It also keeps today's roles. The role model at
    `docs/CLAUDE-DETAIL.md:239` is the managed database's; `app_worker` stays here while `db/testdb.mjs` and `db/test/spine.test.mjs`
    use it (ruling E3; its removal goes to P003-A.U, named in E's report section).
  - Success: E2, E7 and E14 (run from a second worktree, the defaults are the main checkout's), and every test's apt canary is
    empty.
- **R3. Running the bootstrap twice changes nothing.**
  - The second run exits 0.
  - These are unchanged: the env file's bytes; `postgresql.conf` and `pg_hba.conf`; `pg_postmaster_start_time()`; and a catalog
    fingerprint. The fingerprint is the roles with their attributes, memberships and settings, the databases with their owners,
    and the app database's extensions.
  - Success: E3. The no-op run is timed 10 times, with the median and the maximum, in `evidence/P001-A.E/restarts.txt`.
- **R4. Each restart brings 18 back, with its data or rebuilt.**
  - K1 to K3: one committed row written before the restart is read after the bootstrap, and the server's major is 18.
  - K4: a new empty data dir and no env file become R2's cluster, and missing binaries are R2's refusal.
  - K5: with the data dir lost and the env file kept, the bootstrap and `scripts/test-db.sh` decide from the cluster, not from the
    env file's keys: a URL that does not log in is replaced, so every URL logs in again (ruling R-E1).
  - Two bootstraps started together on one data dir run one after the other: `flock` on `<data dir>.lock` beside it, held for
    120 s at most and never by the server (ruling R-E5; `.pgdata.lock` is git-ignored).
  - When the pid in `postmaster.pid` is a zombie, the bootstrap waits up to 5 s for it to be reaped, then starts the server; if it is
    still a zombie, it exits non-zero naming it, not after the 30 s wait for readiness (ruling E6: an OOM-killed postmaster and a
    quick re-run are normal work, D-214).
  - Success: E2, E4 to E7, E9, E10, E13 and E15. K2 is measured again with the bootstrap run at once after the kill, 10 runs. In `restarts.txt`, 10 runs of each of K1, K2, K3 and K4's data side all come back. Each kind gets
    the median and the maximum seconds from the bootstrap's start to its exit, with the load average before and after. A server
    started in one tool call is checked in the next call, and the answer is recorded as measured.
- **R5. `make testdb` is the one command, on 18.**
  - The `testdb` recipe of `Makefile` runs `scripts/pg-install.sh` before the bootstrap.
  - `scripts/test-db.sh` uses 18's `psql`, the bootstrap's data dir, socket and port, and the same defaults. It writes the
    provisioner's URL with that port, and exports `PGAPP_ENV` to `node db/testdb.mjs template`.
  - Success:
    - E8, E13 and E14.
    - `make testdb` exits 0 in the main checkout (`evidence/P001-A.E/pg18.txt`).
    - `db/test/*.test.mjs` passes on 18 with `PGAPP_ENV` set, except 3 pre-existing tests named for P003-A.D and P003-A.S: they
      fail at the tribe base 4319fe9 too, on the 15 binaries in `db/rehearse.mjs` and `scripts/slow-query-report.sh` (ruling E10). This is the check D-201 left to E: 18 runs AFTER triggers as the role
      that queued them (register :909).
- **R6. Passwords stay in the env file.**
  - The env file is mode 600 and git-ignored, and no password appears in the scripts' output.
  - `scripts/secret-scan.sh` reads the role passwords from the env file where the bootstrap writes it, found the same way; with no
    env file it prints that it checked none (ruling E7). It read `/app/.pgdata-app.env` before. It prints how many of the 4 role
    passwords it checked (`role passwords: 4 of 4 checked`).
  - Success: E2 reads every password from the env file and finds none in stdout or stderr; E11, E12 and E14. `git check-ignore` and
    `bash scripts/secret-scan.sh` are clean (`pg18.txt`).
- **R7. 18's data dir size (D-221, the size E reads).**
  - The size is read after the bootstrap's first run (initdb, roles and database) on a fresh cluster.
  - It is read again after `make testdb` (the migrated template) on the main checkout's cluster.
  - Each size is set against `df -B1 --output=avail` of its folder.
  - Success: four numbers in `restarts.txt`.

## Known limits

- A stale `postmaster.pid` that names a live postgres-owned process (pid reuse; deliberate only, D-214; review F6) makes the
  bootstrap say "already running" and exit 1 after its 30 s wait, printing pg_isready's message.
- Any failed login, not only a wrong password, makes the bootstrap and `scripts/test-db.sh` rewrite the passwords (fix check N1;
  deliberate only, for example 47 open connections against a cap of 50); running processes on the old URLs then lose their login.
  T014 narrows it to SQLSTATE 28P01.
- The login checks pass each live URL as a psql argument, readable in the process list while psql runs (N4; deliberate only);
  nothing reaches stdout, stderr or the env file.
- Two `scripts/test-db.sh` runs at once can fail one ("tuple concurrently updated"), and a failed password change can write the
  unused password to the server log inside the mode-700 data dir (N5; pre-existing, deliberate only). `make testdb` is safe: the
  bootstrap's lock staggers the runs.

## Out of scope (E must not)

- Write a CI workflow: D-201 puts CI on `ubuntu-26.04` in the pocket that writes the first workflow.
- Change D-201's choice: 18 without JIT, the PGDG source, and the upgrade date.
- Change roles, migrations or tuning. The managed database's roles are R's.
- Change the other places that still name 15 or `/app`: `db/testdb.mjs` (its default env path), `db/rehearse.mjs`,
  `scripts/restore-smoke.sh` and `scripts/slow-query-report.sh`. Ruling E4: `db/testdb.mjs`'s default env path is fixed by E only if R5 needs it, else P003-A.U; `db/rehearse.mjs` goes to P003-A.D;
  E's report section names the owning pockets of the other two. Also excluded are
  the legacy callers in `apps/shim/server.py` and `backend/server.py` (P001-A.S4).

## Tests

Two files in the new folder `scripts/test/pg/`, outside the harness layer (`scripts/suite.mjs` reads only `scripts/test/*.test.mjs`).
The restart tests need root, PostgreSQL 18 and a server per test, so the harness, which runs everywhere, does not run them. Each
test runs the scripts with a PATH whose first folder holds `apt-get`, `apt`, `curl` and `wget` stubs. Each stub logs its call and
fails, so neither today's code nor a planted defect can install anything. Each test also makes its own folder under `/var/tmp`
(`drwxrwxrwt`, so the postgres user can reach it), its own free port and its own env file. Each test stops its own cluster with
`pg_ctl -m immediate` and deletes its folder, and kills only the pids it read, never by pattern.

`scripts/test/pg/p001-pg-install.test.mjs`, with stubs for `apt-get`, `dpkg`, the setup script and `postgres`:
- `E1 install: with 18 present it exits 0 and calls neither apt nor the setup script`
- `E1 install: with 18 absent it checks postgresql-common, runs the setup script with -y, then installs postgresql-18 without recommended packages, in that order`
- `E1 install: a changed setup script, a failing step or no 18 binary afterwards stops it non-zero before the next step`

`scripts/test/pg/p001-secret-scan.test.mjs`, on a copy of the scan in a new git repository with a planted password:
- `E11 secret scan: it reads the role passwords from the env file beside the main checkout's data dir and finds a planted one`
- `E12 secret scan: with no env file it says so instead of passing over the role passwords`

`scripts/test/pg/p001-pg-restart.test.mjs`, as root with 18 installed:
- `E2 bootstrap: an empty data dir and no env file become a running 18 with the roles, the database and an env file of mode 600, and no password in the output`
- `E3 bootstrap: a second run changes nothing`
- `E4 bootstrap: after a fast stop it comes back with the committed row`
- `E5 bootstrap: after the postmaster is killed it comes back with the committed row`
- `E6 bootstrap: after every server process is killed at once it comes back with the committed row`
- `E7 bootstrap: with no 18 binaries, or a data dir the postgres user cannot reach, it exits non-zero, names the fix and calls no apt`
- `E9 bootstrap: run at once after the postmaster is killed, it waits for the zombie to be reaped and comes back with the committed row`
- `E10 bootstrap: a postmaster pid that stays a zombie stops it non-zero within 15 s, naming the zombie`
- `E13 bootstrap and test-db: after the data dir is lost and the env file kept, a run makes every URL log in again`
- `E14 bootstrap, test-db and the secret scan, run from a second worktree, use the main checkout's data dir and env file`
- `E15 bootstrap: two runs started together both exit 0 and the committed row is kept`
- `E8 test-db: on the bootstrap's data dir and port it adds test_provisioner once, writes its URL with that port and hands the env file to the template step`

E8 replaces `node` on the child's PATH with a stub that logs its arguments and `PGAPP_ENV`. The real template is built by
`make testdb` (R5), because a recorded run's worktree has no `node_modules`.

## Planted defects

Two lists for `node scripts/mutate.mjs`, written at the final code: `specs/P001-A.E/defects/install.json` (tests:
`scripts/test/pg/p001-pg-install.test.mjs` and `scripts/test/pg/p001-secret-scan.test.mjs`) and `specs/P001-A.E/defects/restart.json` (test:
`scripts/test/pg/p001-pg-restart.test.mjs`). Each runs once at the final code and again after a fix pass that changes its files.
Every defect must be caught (0 survivors). A defect that no test could catch is not planted; it is named in the simplify pass.

`scripts/pg-install.sh`:
- the present-binary check is skipped, so apt runs every time;
- the `dpkg -V` guard is dropped;
- a failing setup script is ignored;
- recommended packages are installed;
- the package's major is 17;
- the final version check is dropped.

`scripts/secret-scan.sh`:
- the role passwords are read from `/app/.pgdata-app.env` again.

`scripts/pg-bootstrap.sh`:
- the missing-binary branch installs with apt again;
- the default major is 16;
- the reach check is skipped;
- the start step is skipped when the server is down;
- a leftover `postmaster.pid` counts as running;
- the stop step does not stop;
- the env file is rewritten every run;
- the env file is mode 644;
- a URL is printed;
- the settings block is appended every run;
- the server restarts every run;
- `listen_addresses` is `*`;
- `app_user` is created as superuser;
- the bootstrap does not wait for a zombie postmaster;
- the bootstrap decides from the env file's keys alone (K5);
- the bootstrap takes no lock;
- the bootstrap, `scripts/test-db.sh` and the secret scan each find their default with `--show-toplevel`, the worktree's root (three
  plants; the scan's is in this list because E14 catches it).

`scripts/test-db.sh`:
- the 15 path stays;
- the port is fixed at 5432;
- `PGAPP_ENV` is not exported.

## Review (Rule 70 as D-213 amends it)

One Opus reviewer reads the build with both pairs of lenses:
- correctness, with a spec and fact check;
- evasion in normal work, with break it and reproduce.

The reviewer gets both defect lists and plants defects of its own. The reviewer also tries the restarts by hand. The findings are
typed and graded (Rule 72) in `evidence/P001-A.E/review.md`, and the head rules on them.

One fix pass follows, test first with a red log, and then one fix check: a new Opus reviewer reads the fix diff and the code it
touches. A third reader runs only if the check finds a new blocker or major. Minors go to a follow-up pocket.

## Record and mark (after the merge, from the main checkout, as P001-A.B did)

- `python3 scripts/progress.py record P001-A.E -- 'PATH=/opt/node24/bin:$PATH node --test --test-concurrency=1 --test-reporter=spec --test-reporter-destination=stdout --test-reporter=junit --test-reporter-destination=evidence/P001-A.E/tests/results.xml scripts/test/pg/p001-pg-install.test.mjs scripts/test/pg/p001-secret-scan.test.mjs scripts/test/pg/p001-pg-restart.test.mjs'`
  - The inner command is one quoted argument, so `$PATH` reaches the whitelist as written.
  - It writes `evidence/P001-A.E/tests/results.xml` and `evidence/P001-A.E/tests/run.txt`. Commit them.
- `python3 scripts/progress.py mark P001-A.E done`, then tick T013.

## How success is measured

- Each test file is red before its code exists or changes, with red logs in `evidence/redlogs/` recorded by
  `node scripts/redlog.mjs record P001-A.E --covers <files> -- <command>`. Then every test is green.
- Both defect lists end with 0 survivors.
- `restarts.txt` holds 10 runs per varying number, each with the median, the maximum and the load (`docs/CLAUDE-DETAIL.md:160`).
- Nothing else broke: at the final code, `node scripts/suite.mjs` exits 0 with only its known-red items (`evidence/P001-A.E/suite.txt`),
  and `node scripts/gate.mjs check`, `node scripts/summaries.mjs stale`, `node scripts/summaries.mjs check` and
  `bash scripts/secret-scan.sh` pass.

## Assumptions

- The session runs as root with `runuser`, and the image keeps the `postgres` user, PostgreSQL 16 and the PGDG setup script
  (D-157, D-201).
- `/var/tmp` stays `drwxrwxrwt`, as it is today.
- Documents are as read on 12 Dec 2026.
