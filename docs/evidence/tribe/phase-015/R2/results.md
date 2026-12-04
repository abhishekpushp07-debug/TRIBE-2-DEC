# Tribe 15 R2: preview mongod open-file limit and test hygiene (no product change)

Base: T15-R1 `b71824a`. Operations record: `docs/ops/preview-environment.md`.

## 1. mongod's open-file limit (preview environment, outside the repository)
- **Before:** `Max open files 1024 1048576`. mongod had one `TooManyFilesOpen` abort, and 7,534 `Too many open
  files` errors when accepting connections.
- **Change:**
  - `minfds=64000` in `/etc/supervisor/supervisord.conf` `[supervisord]` (the read-only `conf.d` file is
    untouched);
  - `prlimit` applied to the running supervisord;
  - a clean mongod shutdown (`shutdown` command); supervisor restarted it.
- **Unchanged:** the program line `/usr/bin/mongod --bind_ip_all` and the default data directory. There were 36
  databases, with the same document counts before and after.
- **After:** `grep "open files" /proc/$(pgrep -x mongod)/limits` gives `Max open files 64000 1048576 files`.
  mongod has not restarted since (uptime 1:09 at the end, across three full runs).

## 2. Leak check, sampled through full runs the supported way
mongod's open files (`/proc/<pid>/fd`) and `serverStatus().connections.current` were sampled every 1 s. Client
connections per process (`ss -tnp`) were sampled every 5 s.

| | Open files | Connections |
|---|---|---|
| Baseline before run 5 | 518 | 54 (preview API 51, sampler 3; no test process) |
| Peak, run 5 | 798 (+566 s) | 182 (+587 s, the e1 T14 surge tests' spawned workers) |
| End, 20–60 s after the run | 538 | 64 (preview API 61, sampler 3; **0 from tests**) |
| Peak, run 4 | 895 of the new 64,000 limit | 172 |

- **Per process (run 5):**
  - The two xdist workers' own connections averaged 7 to 19 per fifth of the run, with peaks of 63 and 105 while a
    test held several clients. There was no steady climb, and both went to 0 when the session ended.
  - 54 short-lived client processes (spawned workers and command-line runs) held at most 36 connections each, and
    all of them ended.
- **What is left at the end** is the preview API process only, at 51 to 61 connections. That is its own pool (the
  API's Motor pool and its in-process worker), kept warm after serving the harness and hygiene tests during the
  run. It is not a test client.
- **Open files** settle about 20 above the start. Those are WiredTiger table handles for test databases touched
  during the run, closed later by WiredTiger's idle sweep. They are bounded by the number of tables and do not grow
  per module.

### Test hygiene fixes (tests only)
1. **A new client per call (e1 helpers).**
   - 14 `e1_tests` files made a new `MongoClient(MONGO_URL)` per call and never closed it.
   - They now share one client per process through the new `e1_tests/shared_mongo.py`, which is closed at exit.
   - One test closed that client in its `finally` block; it no longer does.
2. **Source written into the watched tree.**
   - `tests/test_t14_p3_scoped_pause.py` wrote old code into `backend/modules/platform_events/_rollback_*.py`
     during the run. That made uvicorn's `--reload` restart the preview API mid-suite (about 30 restarts per file
     in the backend log), and the restarted API's worker competed with the load tests.
   - The module is now built in memory from `git show`. Run 5 had **0 backend reloads**.
3. **Load measurements now run alone.**
   - A new marker, `load_isolated`, takes the existing exclusive quiet-db lock, so no other test runs during these
     tests.
   - It is on the 9 timing tests: T14 Q-3, T14 P3 sign-in p95, T15 P1 Q-9, T15 P5 Q-9, Q-3 and idle, e1 JRN-20
     poison, e1 JRN-17 replay budget, and T7 `test_q3_p99_to_fallback`.
   - T14 Q-3 and T15 P5 Q-3 also wait for a quiet mongod before each surge (fewer than 100 ops/s, 3 samples in a
     row, at most 30 s; 1.5 s when isolated). The Must is unchanged.
4. **e1 JRN-20 counts notice receipts only.** With the preview projection flag on, `security_state` receipts exist
   too, and one run hit `KeyError: sent_at` because of them.
5. **Tried and reverted.** I tried closing the flags and integrations Motor clients before the per-loop reset. It
   broke tests ("Cannot use MongoClient after close"), because `tests/worker_db.py` shares one small client across
   modules and already closes it at teardown.

## 3. Two full runs in a row (after the fixes)
| Run | Result | Backend reloads |
|---|---|---|
| 4 | **715 passed, 4 skipped, 0 failed** (687 s) | 1 (my edit just before the start) |
| 5 | **715 passed, 4 skipped, 0 failed** (682 s) | 0 |

**After run 5:**
- harness `--profile read-only` exits 0;
- the API gate gives `[]`, and the events gate (with direct access) gives `[]`;
- `routes_digest` is `sha256:640c1631ad46403a5286fa2ad18d12454fca8f30c339d104c1f35fe4b6787fed`;
- hygiene is 0;
- preview is unpaused (4 kinds False, `scopes` `{}`).

**Runs on the way that do not count:**
- **Run 1:** the T14 Q-3 pooled p95 was 5.37 s, while the preview API was reloading mid-suite (fix 2).
- **Run 2:** P5 Q-3 was 6.02 s, and e1 JRN-20 failed with `KeyError` (fix 4).
- **Run 3:** 13 failures from my own fix attempts: an import landed inside a code string, and closing shared
  clients broke tests (fix 5). Both were corrected. T14 Q-3 was 5.99 s, its first surge 6.25 s; that is what led
  to the quiet-mongod wait (fix 3).

The `connection closed` failure mode did not appear in any run after the limit change.
