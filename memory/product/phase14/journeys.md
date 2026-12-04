# Tribe 14 — Journeys

All journeys are run by an operator through the `ops` command line and the backend. There is no UI. Bulk runs use the fake provider.

## P1 · Replay
- **JRN-11** (P1)
  - steps: Dry-run a replay of the last day for `security_notice`.
  - expected:
    - A run appears in `events_replay_runs` with a count for each planned outcome.
    - 0 notices are sent.
    - 0 receipts change.
- **JRN-12** (P1, limit)
  - steps: Ask for a replay window of 8 days, or of more than 10,000 events.
  - expected: It is refused with a reason code, and no run is created.
- **JRN-13** (P1)
  - steps: Apply an inspected dry-run.
  - expected:
    - Only the `would_apply` rows take effect.
    - `already_applied` rows send nothing.
    - A run that is expired or was never inspected is refused.
- **JRN-14** (P1, race)
  - steps: Set a restriction watermark on an entity, then dry-run and apply a replay that covers that entity's old events.
  - expected:
    - Those events are listed as `restricted`.
    - No effect is reissued.
- **JRN-15** (P1, crash)
  - steps: Kill the replay with `kill -9` after the effect and before the checkpoint, several times, then resume.
  - expected:
    - It resumes from the last checkpoint.
    - 0 extra sends.
- **JRN-16** (P1, schema)
  - steps: Replay an event with an unsupported schema version.
  - expected: The event is `schema_refused` and not applied.
- **JRN-17** (P1, budget)
  - steps: Run a large replay while signing in and requesting email codes.
  - expected: Sign-in and email request p95 stay within Q-5, and live delivery lag stays within Q-8.

## P2 · Poison messages
- **JRN-18** (P2)
  - steps: Inject a malformed event (unknown type, missing entity, bad shape).
  - expected:
    - It goes to `events_dlq` on the first attempt.
    - 0 provider calls.
    - The entry holds only IDs, type, reason and attempts.
- **JRN-19** (P2)
  - steps: Make the provider fail with a transient error over and over for one event.
  - expected:
    - Backoff retries happen, up to the cap of 5.
    - The event then goes to `events_dlq`.
    - Attempts equal the real calls.
- **JRN-20** (P2, race)
  - steps: Repeat poison events for one entity during a surge of healthy events.
  - expected:
    - The healthy events' p95 lag is within Q-3.
    - Other entities are not blocked.
- **JRN-21** (P2, alarm)
  - steps:
    - Leave a dead-letter entry older than 1 hour.
    - Separately, leave a pending event older than 15 minutes, with the workers paused.
  - expected:
    - `ops status` shows each alarm.
    - Exactly one scrubbed warning log line appears per alarm.
- **JRN-22** (P2)
  - steps: List, show, requeue and discard dead-letter entries.
  - expected:
    - Each action needs `--operator` and `--reason`, and is audited.
    - A requeued entry for a restricted entity, or one that is already applied, sends nothing.
- **JRN-23** (P2)
  - steps: Read `ops status`.
  - expected: It shows offered, accepted, completed and rejected counts for each consumer, with no email anywhere.

## P3 · Scoped pause
- **JRN-24** (P3)
  - steps: Pause `security_notice@v1` with `hold`.
  - expected:
    - It makes no new claims.
    - The relay and any other consumer keep running.
    - Events keep reaching the outbox.
- **JRN-25** (P3, race)
  - steps: Start a notice attempt, pause before it publishes, and let it try to publish.
  - expected:
    - The publish is rejected.
    - The work is held, and is reconciled once on resume.
    - 0 lost and 0 duplicated.
- **JRN-26** (P3)
  - steps: Pause with `drain`.
  - expected:
    - Claimed work finishes.
    - Nothing new is taken.
    - Status shows "drained".
- **JRN-27** (P3, rollback)
  - steps: Simulate a release rollback after a restriction and a discard of a dead-letter entry.
  - expected:
    - The restricted item stays restricted.
    - The discarded entry is not re-run.

## Privacy and regression
- **JRN-28** (privacy)
  - steps: Scan `events_dlq`, `events_replay_runs`, `events_restrictions`, the audit records, `ops` output and the logs.
  - expected: No email, name, code, token or IP appears anywhere.
- **JRN-29** (regression)
  - steps: Run all the Tribe 8–13 suites, the contract test and the harness.
  - expected:
    - All pass.
    - JRN-1 to JRN-10 still hold.
    - `routes_digest` is unchanged.
    - Identity responses are unchanged.
