# T20 P3a-2 · the deadline watcher (CS-138; REQ-178, REQ-181; JRN-124; Q-6; D-92, D-93)

Labels: **measured**, **inferred**, **guessed**. Numbers come from `measure.json`, written by the final suite run.
Only synthetic cases and accounts were used.

## Built
- **`modules/safety/deadlines.py`:** worker kind `safety_deadlines` (one lease slot, TTL 30 s), run by the events
  worker every 15 s.
  - **Gating:** the same as triage (events-worker flag and `safety.triage`), with a whole-kind pause
    (`ops pause safety_deadlines`).
  - **The pass:** it reads open `L` and `S0` cases whose `escalations.p80` is unset. Each case's clock runs from
    `first_received_at` (else `created_at`) to `due_at`. Past 50% and past 80%, one escalation is a compare-and-set
    that records `escalations.p50` / `escalations.p80` (plus the lease fence) only while it is unset. That record
    is what stops repeats, including after a failover.
  - **The alarm:** the CAS winner logs one scrubbed line: `safety deadline: case <id> lane <L|S0> passed <p50|p80>`.
- **Lease model:** while anything is outstanding, the active watcher holds and renews the slot; a standby only
  reads. When nothing is outstanding, the holder frees its slot (the existing `leases.release` semantics: the slot
  document stays, expired). Idle, the watcher only reads: no lease and no write.
- **Where escalations show:** `cases.queues` (`ops safety queues` and the staff queues API) gains
  `escalated_p50` / `escalated_p80` per lane, the console banner's flag. `ops status` gains
  `alarms.safety_deadlines_escalated` and the pause entry.
- **Time:** UTC instants from the database and `datetime.now(timezone.utc)`; the process `TZ` is never read.
- **Test-only short clock:** the `short_clock` fixture (in the test file only) patches `policy.LEGAL_CLOCK` for
  intakes in that test and asserts the production 3 h afterwards. The watcher itself has no test hook: it works from
  each case's stored instants.

## Proofs (measured)
- **Q-6 / JRN-124:** 20 synthetic legal L cases with clocks of 50-88 s. Two real watcher processes shared one lease;
  the active one was SIGKILLed at a random 5-20 s (this run 18.1 s, exit -9), before any threshold.
  - 40 of 40 escalations fired, all by the standby. The worst lag past its threshold was 21.7 s (≤ 60 s).
  - 0 duplicates, 40 alarm lines, all matching the scrubbed pattern.
- **Idle:** a pass with nothing outstanding writes 0 lease documents. A standby pass while another watcher holds
  the slot returns `standby` with no write. The queue flag counts `[1, 1]`, and the slot is freed when the case
  closes.
- **Timezone matrix:** the watcher CLI run under `TZ` Asia/Kolkata, UTC and America/Los_Angeles on identical cases
  (none, p50 only, both). 0 mismatches.
- **D-93 carry 1:** 20 legal `remove_avatar` rounds, killed at each write point in turn (`prepared`, `locked`,
  `legal_hold`, `effect_profile`, `effect`, `committed`, `reviewed`), recovered by a same-key retry or the
  reconciler. 17 applied, 3 aborted, 0 violations.
  - Applied means: avatar cleared, asset revoked, exactly one profile revision, case closed and `legal.state`
    applied, legal hold active, both decision marks set.
  - Aborted means: avatar, asset and revision untouched, case open, no hold left.
- **D-93 carry 2 (breaker):** `test_t16_p5_breaker` recovery passed in both suite runs this pocket. It did not
  flake, so no root cause was found or needed. Nothing was loosened or skipped.

## Suite and gates (measured)
- **Run 1:** 994 passed, 7 failed, 6 skipped. All 7 failures were OpenAPI snapshot parity: I had not regenerated
  the snapshot after adding the two queue counts. After regenerating it, the 7 contract files passed (31 passed).
- **Run 2** (sequential, after that fix): **1001 passed, 0 failed, 6 skipped**.
- **Gates:** contract `[]` against N-1 T19-C1, events `True []`, policy `[]`. Harness exit 0, hygiene clean (606).
- **Preview:** every worker kind unpaused (`safety_deadlines` included), scopes `{}`, 0 open DLQ, staff empty,
  safety collections 0, 0 synthetic orphan profiles. The preview's `safety_deadlines` slot document is expired:
  the watcher took the slot while the live e1 tests had L/S0 cases open and freed it when they closed.
