# P001-A.E · Review (T008) and fix pass (T009)

The review: one Opus reviewer with both pairs of lenses (correctness with a spec and fact check; evasion in normal work with break
it and reproduce), Rule 70 as D-213 amends it, at e-v1 95980cd. It ran both defect lists (install 7 of 7, restart 17 of 17 caught)
and planted 8 defects of its own: 4 caught, 3 survived (F3), and 1 survived that changes nothing (`scripts/test-db.sh` without
`-p`, the same port by default). It reproduced K1, K2 (after the reap and at once), K3, a full tmpfs, a read-only data dir and a
fresh first run on a private 18 cluster. On the shared cluster it ran one no-op bootstrap; the server's pid did not change.

## Findings, as the reviewer gave them

| id | finding | type | grade | when |
|---|---|---|---|---|
| F1 | With the data dir lost and the env file kept, the bootstrap exits 0 and writes no credentials: it decides from the env file's keys alone (`scripts/pg-bootstrap.sh:138-141`), so every URL fails with "password authentication failed". `scripts/test-db.sh:17` has the same gap. | new requirement | major | normal work |
| F2 | `specs/P001-A.E/tasks.md`: T005 names `/proc` (it leaves the repository); T007 names `scripts/slow-query-report.sh`, which no entry matches. The crucial check fails at the fold. | breaks D-208 | minor | normal work |
| F3 | No test covers the defaults found through git's common dir (R2, R5, R6). `--show-toplevel` plants in the bootstrap, `scripts/test-db.sh` and `scripts/secret-scan.sh` all survived. | new requirement (a test) | minor | normal work |
| F4 | `evidence/P001-A.E/pg18.txt` holds no run of `bash scripts/secret-scan.sh`, though R6 cites one. Its `make testdb` and database tests ran at 9fba434 from wt-E, not at the final code from the main checkout. | breaks R5 and R6 success lines (evidence) | minor | normal work |
| F5 | With the server down, two bootstraps started together made one exit 1 within about 0.15 s, in 3 of 3 tries. No row was lost and nothing hung. | new requirement | minor | normal work |
| F6 | A stale `postmaster.pid` naming a live postgres-owned process gives "already running", then exit 2 after 30.4 s with no message. | not given | minor | deliberate only |
| F7 | The hand-offs of rulings E3 and E4 are in the spec but in no task line, and T011 leaves them out. | cut | minor | normal work |

## The head's rulings

- R-E1 (F1): fix, test first. The bootstrap decides from the cluster's real state; a new data dir or missing roles give a fresh,
  consistent env file. The same fix for `scripts/test-db.sh:17`. Restart kind K5, "data dir lost, env file kept", with a test that
  fails first and one plant.
- R-E2 (F2): fix the task lines. Check them with gp-crucial2's `scripts/crucial.mjs` in a throwaway worktree, with E's six entries.
- R-E3 (F3): one test runs the three scripts from a second worktree; the three `--show-toplevel` plants must be caught.
- R-E4 (F4): after the fixes, run T007's block again at the final code, in a throwaway worktree of e-v1 if the main checkout stays
  on tribe, with the secret scan's "4 of 4 checked" line; replace `pg18.txt`, naming the commit.
- R-E5 (F5): fix, normal work. Serialise the bootstrap with `flock` on a lock file beside the data dir, with a test that fails first.
- R-E6 (F6): deliberate only: a known limit, one line in the spec. Print pg_isready's message when the 30 s wait ends.
- R-E7 (F7): the hand-offs go into T011's text.

## Answers (fix pass at 062ef1b, test first)

- F1, fixed. The bootstrap rewrites the env file when a key is missing or its URL does not log in (`psql -X`, 5 s connect
  timeout). `scripts/test-db.sh` replaces the provisioner's line in the same case, instead of appending a second one. K5 is in the
  spec. E13 was red in `evidence/redlogs/P001-A.E.r5.log` ("PG_APP_USER_URL does not log in") and is green now. The plant
  `env-keys-alone` is caught.
- F2, fixed. T005 says "the proc file system", and T007 names P003-A.S's slow-query script. Checked in a throwaway worktree of
  gp-crucial2 with E's six entries: `crucial_ok true (97 commits judged, 64 task lines judged)`.
- F3, fixed. E14 runs the bootstrap, `scripts/test-db.sh` and the scan from a second worktree of a new repository. It proves that the
  data dir and env file are the main checkout's, and that the scan checks 4 of 4. E14 was red in r5 on the scan's new line; its
  location assertions already held. The three `--show-toplevel` plants are caught.
- F4, fixed. The blocks, `make testdb`, the database tests, the scan and the harness ran again at 062ef1b in a detached throwaway
  worktree of e-v1 (the main checkout stays on tribe), after `npm ci`. `pg18.txt` keeps T003's install and E10's run at the base,
  and its R5 and R6 section is new. `restarts.txt` and `suite.txt` are replaced. Results (measured): `make testdb` exits 0 in
  0.477 s; the database tests pass 24 of 27, and the 3 that fail are E10's pre-existing ones. The scan prints "role passwords: 4 of 4
  checked" and total hits 0, and 0 files hold a password. The shared server's pid is unchanged. Harness: 343 tests, 341 pass,
  2 known red. Gate ok; stale and check exit 0.
- F5, fixed. `flock -w 120` on `<data dir>.lock` beside the data dir; `.pgdata.lock` is git-ignored. Found on the way: the server
  inherited the lock's descriptor from `pg_ctl start`, so the next run waited 120 s. The start now closes it (`9>&-`). E15 was red
  in r5 (on a new data dir, one of the two runs exited non-zero) and is green now. The plant `no-lock` is caught.
- F6, a known limit in the spec. The 30 s wait now ends with "not ready after 30 s (pg_isready's message); see the server log",
  exit 1.
- F7, done. T011 names each hand-off: `app_worker` and `db/testdb.mjs`'s default env path to P003-A.U; `db/rehearse.mjs` to
  P003-A.D; the slow-query script to P003-A.S. The restore-smoke script has no owner in the guide, so it goes to P001-A.X, which
  keeps or deletes it.
- Also: under `pipefail`, reading a key from a missing env file stopped the new check. `|| true` fixes it; the restart tests found it.

Defect lists after the fix pass: install 7 of 7 caught, restart 22 of 22 (17, plus `env-keys-alone`, three `--show-toplevel` and
`no-lock`). Red logs: r5 (E13 to E15) and r6 (E11's "1 of 4 checked" line).

Restart times at 062ef1b (measured, 10 runs each, 4 CPUs; the median and the maximum from the bootstrap's start to its exit):
K1 0.403 and 0.415 s; K2 0.399 and 0.458 s; K3 0.436 and 0.448 s; K4's data side 1.157 and 1.306 s; the no-op run 0.285 and
0.303 s (0.244 s before: the three login checks); K2 at once 1.993 and 2.377 s. Every run came back with its row.
