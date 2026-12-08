# P004 close report: command spine (idempotency, outbox, worker, provider inbox, clock) (2026-12-08)

**A. Scope restated.** Engine tables in the production chain (`0003_command_spine`):
- `app.idempotency_keys`, `app.outbox_events`, `app.provider_inbox`;
- `app.audit_log` (append-only);
- `app.session_epochs` plus `app.logout_everywhere` (D-144; SECURITY DEFINER, owned by the NOLOGIN role `epoch_admin`).

All of them have FORCE row security, USING and WITH CHECK, FK and filter indexes, and least-privilege grants. The probe command, probe consumers, effects and backfill fixture are TEST-ONLY (`9003_command_probe`, `apps/*/src/testing/`). Provider signing is a **test double**; there are no real provider keys.

**RED honesty.** For P004 I wrote most of the code before its tests. To show the tests can actually fail, `evidence/red-mutations.log` reruns them on deliberately broken builds:
- the conflict check is off;
- the unique-key guard is removed;
- SKIP LOCKED is removed;
- the re-read is skipped;
- reconcile is skipped;
- jobs never go dead.

Each broken build turns its tests red: C, D, E, J, K, L/M and P (6 failing plus 1 timed out). The fixes after tester iteration 32 (`green-iter32-fixes.log`) also have no RED log.

| Pocket | Status | Evidence |
|---|---|---|
| B idempotency_keys | ✅ unique (actor, operation, key), sha256 of canonical body, TTL, CHECK refusing secret-like keys in `response_ref` | `0003_command_spine.sql` |
| C same key + body → replay, one effect | ✅ (signed link re-derived, never stored) | `make-verify-app.log`, `red-mutations.log` |
| D different body → 409 | ✅ | same |
| E concurrent duplicate | ✅ waits on the unique index, then replays. The barrier is proven: the 2nd started before the 1st committed (`evidence E … overlap:true`) | same |
| F keys scoped per actor | ✅ | same |
| G no long-lived secret stored | ✅ CHECK + test | same |
| H outbox in the command transaction | ✅ | same |
| I rollback leaves no outbox row | ✅ | same |
| J claim with SKIP LOCKED | ✅ both claim transactions open at a barrier, distinct txids, disjoint 30 + 20 of 50 | same |
| K re-read hook | ✅ withdrawn subject → `skipped_stale`, no effect | same |
| L at-least-once | ✅ the same job run twice gives 1 effect | same |
| M backoff + jitter → dead; replay | ✅ 0.5×1000, 0.5×2000 ms (jitter pinned); dead with reason; replay writes an audit row; operator CLI `ops.js replay` | same |
| N provider_inbox | ✅ one accepted row per (channel, merchant, event id); a mismatch goes to review once per digest | same |
| O raw body | ✅ HMAC over raw bytes; re-serialised JSON is refused; stale timestamp and wrong merchant are refused | same |
| P remote outside transactions | ✅ `outbound()` guard in both apps (`packages/policy/src/guard.ts`); crash after the remote call → restart reconciles, 1 provider call, 1 effect | same |
| Q Clock port | ✅ no `Date.now()` / `new Date()` in `apps/*/src` (test); TestClock drives due times and leases | same |
| R time rules | ✅ 18:00 IST = 12:30 UTC; `formatIST` / `fromIST` | same |
| S metrics | ✅ `Outbox.metrics()` + `ops.js metrics` | same |
| T graceful drain | ✅ SIGTERM: the job in hand finishes, 4 handed back, exit 0 | same |
| U load sanity | ✅ 10k jobs, 2 workers, **0** backends waiting on locks in 40 samples | `meters.txt` |
| V docs | ✅ `usage-contract.md` | |
| W converge | ✅ D-143 limiter (exact sliding log; actor 300/min, IP 1200/min; one limit's refusal uses no slot of the other); D-144 backfill + epoch function; the tester's 6 minor findings handled (5 fixed, the test-only 404 noted) | `green-iter32-fixes.log` |
| X evidence | ✅ | |
| Y tester | ✅ iteration 32: all JRN-1301..1316 pass | `/app/test_reports/iteration_32.json` |
| Z close | ✅ | |

## Quality requirements (measured)
| Q | Must | Measured | Verdict |
|---|---|---|---|
| Q-1301 duplicate effects (retry, concurrent duplicate, double delivery; 500 trials each) | 0 | 0 | Pass |
| Q-1302 throughput, 2 workers, 10k jobs | ≥ 200/s | **1235/s** (16-CPU pod, V-35) | Pass |
| Q-1303 p95 commit → consumer start, idle, 200 samples | ≤ 2 s | **0.025 s** | Pass |
| Q-1304 planted forged / mismatched events applied (200) | 0 | 0 | Pass |
| Q-1305 max accepted per actor in any rolling 60 s | ≤ 330 | **300** | Pass |

**P002 / P003 intact.**
- `make verify`: 74/74 on the pod and on a fresh `git clone` (`make-verify-git-clone.log`). This includes the P003 isolation suite (0 foreign rows), the rehearsal (0 diffs) and the lints (9 protected relations, 0 problems).
- `tribe_dev` lint: ok, with 5 protected relations.
- Restart tests (`restart-tests.txt`): backend restart, kill -9 API and PostgreSQL stop each back to 200 within 1.3 s.
- Legacy counts and diff unchanged (tester).
- The tester's preview webhook rows (`TEST_*`, 2 inbox and 1 outbox) were removed by the superuser.
