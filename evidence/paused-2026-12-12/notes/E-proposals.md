# P001-A.E proposals for the fold (T011; not committed). Base: e-v1 at the commit after dd0bbad (T010 ticked).

## 1. Register entry (append to `plan/02-decision-register.md`; next ids after it: D-224, C-128)

## D-223 · PostgreSQL 18 here: one shared cluster in the main checkout's root, reached through git's common dir, with a lock and a reach check (P001-A.E)
- **Status:** decided, 2026-12-12, by P001-A.E (D-195, D-201; the head's ruling E2). Amends D-157 consequence 5 (register :48) and D-201's E bullet (:904), as quoted below; keeps D-201's choice of 18 without JIT.
- **Evidence (measured):**
  - Reach: the postgres user reaches the main checkout and not the scratch folder where pocket worktrees live (`evidence/P001-A.D/postgres.txt`, R2: exit 0 and exit 1); `/app`, the old bootstrap's data dir, does not exist here.
  - At 062ef1b, in a detached worktree of e-v1 (`evidence/P001-A.E/restarts.txt`, 10 runs each, 4 CPUs): the bootstrap brings 18 back with a committed row after a fast stop (median 0.403 s), a killed postmaster (0.399 s; at once, waiting for the zombie, 1.993 s), every server process killed (0.436 s) and an empty data dir (1.157 s); the no-op run takes 0.285 s.
  - `make testdb` exits 0 in 0.477 s on the shared cluster; the database tests pass 24 of 27 on 18, the 3 others fail at the tribe base too; the secret scan checks 4 of 4 role passwords, 0 hits (`evidence/P001-A.E/pg18.txt`).
  - Tests E1 to E15 (`scripts/test/pg/`): E14 runs the bootstrap, `scripts/test-db.sh` and the scan from a second worktree and finds the main checkout's data dir and env file; E15 starts two bootstraps together (one failed without the lock, in the review's 3 of 3 tries); E13 keeps the env file and loses the data dir (K5); E7 refuses a data dir the postgres user cannot reach. Defect lists: install 7 of 7, restart 22 of 22 caught.
  - A killed postmaster stays a zombie until PID 1 reaps it, 1.56 to 1.71 s here, and `pg_ctl` takes a zombie for a running server; a server started by `pg_ctl` inherited the lock's descriptor until the start closed it.
- **Options:** (a) a data dir in each worktree's root: unreachable by the postgres user in the scratch folder, and one cluster and port per worktree; (b) a fixed folder outside the repository, such as one under `/var/lib/postgresql`: reachable, but outside the repository, and the git-ignored names at `.gitignore:108-109` go unused; (c) one cluster in the main checkout's root (`.pgdata/`, the env file `.pgdata-app.env` beside it), found through git's common dir by `scripts/pg-bootstrap.sh`, `scripts/test-db.sh` and `scripts/secret-scan.sh`; the bootstrap takes `flock` on `.pgdata.lock` beside the data dir and checks that the postgres user can reach the data dir's parent.
- **Choice:** (c). `PGDATA` moves the data dir and the env file together; `make testdb` runs `scripts/pg-install.sh` and then the bootstrap, so a new container needs that one command.
  - D-157 consequence 5, "Every machine-specific setup must live in a re-runnable script in the repository, because the container does not persist.", gains: "The dev database lives, git-ignored, in the main checkout's root, shared by its worktrees, and `make testdb` rebuilds it in a new container (D-223)."
  - D-201's E bullet, "E: the bootstrap starts 18 from `/usr/lib/postgresql/18/bin` and installs nothing. One re-runnable script in `scripts/` (D-157 consequence 5), test-first in E, runs the image's `/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y` and `apt-get install -y --no-install-recommends postgresql-18`", gains: "The script is `scripts/pg-install.sh`; it first refuses a `postgresql-common` that `dpkg -V` shows changed, and `make testdb` runs it before the bootstrap (D-223)."
- **Reason:** the measured reach decides where the data can live; one dev database serves every worktree, as `/app` did on the pod; the lock answers two worktrees' test runs starting together (normal work, review F5); the reach check names the fix instead of an initdb error. Nothing new is placed outside the repository (D15, D16).
- **Undo:** set `PGDATA` (and `PGAPP_ENV`) to another folder the postgres user can reach; for a data dir per worktree, change the default in the three scripts from `--git-common-dir` to `--show-toplevel` (E14 then fails, by design); delete the two quoted additions.

Add after D-157's and D-201's Undo lines: "- **Amended by D-223:** …" with the quoted text above.

## 2. Row E of the table in `reports/P001-A.md` (line 15)

Before: `| E | keep | PostgreSQL comes back after stop, kill or new container | one idempotent command restores it; passwords only in the env file | none | D |`
After: `| E | keep | PostgreSQL comes back after stop, kill or new container | `make testdb` restores 18 after a stop, a kill, a lost data dir or a new container; passwords only in the env file | none | D |`

## 3. E's section (append to `reports/P001-A.md`)

## P001-A.E · PostgreSQL comes back after stop, kill or new container — built, review answered
At 062ef1b, `make testdb` installs 18.7 once per new container (`scripts/pg-install.sh`, 10.078 s here, no JIT) and the bootstrap brings it back with its row after a stop, a postmaster kill, every process killed or an empty data dir: medians 0.403, 0.399, 0.436 and 1.157 s over 10 runs [measured] (`evidence/P001-A.E/restarts.txt`, `pg18.txt`).
One shared cluster in the main checkout's root (D-223), with a lock, a reach check and a 5 s wait for a zombie postmaster (1.993 s at once); a lost data dir with the env file kept is rebuilt (K5); passwords only in the env file, and the scan checks 4 of 4 [measured].
Tests E1 to E15; defects install 7 of 7, restart 22 of 22; database tests 24 of 27 on 18 (3 pre-existing). Simplify: 15 lines cut (9fba434). Review: 1 major fixed, 6 minors; fix check: 6 minors, T014 follows (`evidence/P001-A.E/review.md`).
Hand-offs: `app_worker` and `db/testdb.mjs`'s default env path to P003-A.U; `db/rehearse.mjs` to P003-A.D; the slow-query script to P003-A.S; the restore-smoke script, with no owner in the guide, to P001-A.X.
Next: F.
- **Report line:** P001-A.E 062ef1b (code): D-223; 18 back after stop, kill, lost dir, new container, 0.40 to 1.16 s medians (10 runs); defects 29 of 29; 1 major fixed

## 4. HANDOFF.md

Progress line (replaces the current one's first sentence and its ids): "Progress 0.35% (13 of 3,733 pockets): P001-A.PROG, P001-A.D, P001-A.I, P001-A.A, P001-A.B, P001-A.C and P001-A.E are done, and P001-A.G, H, J, K, L and U are retired and counted done with no work (D-195). Next ids D-224, C-128."

Step 3 (replaces the current step 3): "3. P001: A, B, C, D, E, I and PROG are done (I T093 and A T086 merged), and G, H, J, K, L and U are retired and counted done; the rest of P001-A follows D-195's table, S4 with D-219's name proof, M and T in the second retired pass (D-222). E's follow-up T014 (N1, N2: rewrite a password only on SQLSTATE 28P01) is one `[head]` pocket. In a new container, run `make testdb` first (it installs 18 once, D-201, D-223); the first new container after E's merge records that run's time in `evidence/P001-A.E/new-container.txt`."

## 5. For `plan/crucial-paths.txt` (ruling E1; T012)

CRUCIAL's T003 runs without these six entries, because E is not merged yet; the head adds them once CRUCIAL is on tribe:
scripts/pg-install.sh
scripts/test/pg/
specs/P001-A.E/defects/
evidence/redlogs/P001-A.E.*
evidence/P001-A.E/
evidence/P001-A.E.mut-*/
