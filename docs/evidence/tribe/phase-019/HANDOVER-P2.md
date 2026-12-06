# Handover → Tribe 19 P2 (CS-134, triage by severity and SLA)

**State at handover:** T18-C1 is Released. The Tribe 19 commits are:
- H1 `2e61c58`
- P1a `fd40b83`
- P1b `32791e2`
- P1-R1 `6af6788` (REQ-155: every live account resolves; only unknown or erased handles stay unresolved)

On P1-R1: the full suite is **936 passed, 6 skipped**. The contract, events and policy gates all report `[]`. The
read-only harness exits 0 with hygiene clean. Preview is unpaused.

I stopped here on purpose. P2 touches the events framework in many places (lease kinds, subscriptions, the gate's
accepts map, the flag registry version and several pins), and has kill -9 proofs at every write point. It would not
fit safely in what was left of my context. Read only the P2 sections of `requirement.md` (REQ-132–136, Q-5, Q-6,
Q-9) and `journeys.md` (JRN-98–101), plus D-73.

## What P1 left for P2
- **Reports:** `backend/modules/safety/store.py`, collection `safety_reports`. Each document has:
  - `_id: rpt_<ULID>`, `reporter`, `subject`;
  - `resolved`: when true, `subject` is the account ID; otherwise it is an opaque `h:<sha>` key, and such a report
    must **never touch cases**;
  - `kind`, `category`, `note` (never copy it anywhere), `state` (`received`; P2 adds `in_review` and `reviewed`),
    `open: true`;
  - `received_at` (UTC, in milliseconds), `reviewed_at`, `rev`, `pending_events`.
- **Indexes:** `safety.0001` (pending_events), `safety.0002` (a partial unique index on reporter + subject + category
  while `open`) and `safety.0003` (reports by reporter). The ledger count pin is
  `e1_tests/test_tscheck_t10_ledger_registry.py` (35 now). New cases and versions collections each need a
  migration, and the pin goes up by that many.
- **Category table:** `backend/modules/safety/policy.py` is already `safety_policy v1`, with
  `TABLE[category] = Rule(severity, clock)` and the exact REQ-132 clocks: S0 2 h, L 3 h, S1 24 h, S2 36 h, S3 7 d.
  `SELECTABLE` leaves out `legal_order`. P2 reads severity and clock only from here.
- **Event:** `moderation.report_received` v1 is registered in `platform_contracts/registry.py` as `ids_only`,
  producer `safety`, `consumers={}`, using the identity envelope (`entity_id` = the report ID, `rev`).
  - `safety_reports` is already in `platform_events/relay.py` `SOURCES`.
  - The allowlist entry `platform_events->safety_reports` exists in `docs/contracts/direct_access_allowlist.json`.

## How to add the `safety_triage` consumer
Model it on `platform_events/security_state.py`. It is the closest existing consumer: an optional, flag-gated
consumer with an idempotent effect, receipts, the kind pause and the scoped pause `<consumer>@v1`, DLQ entries, a
crash CLI and `CRASH_POINTS`. The handler can live in `modules/safety/triage.py`; the framework pieces stay in
`platform_events`.

1. **Subscription:**
   - Add `"safety_triage": ("moderation.report_received",)` to `relay.SUBSCRIPTIONS`.
   - Add `"safety_triage"` to `relay.OPTIONAL`.
   - The worker adds it to `OPTIONAL_ON` while flag `safety.triage` is on, the way `relay_step` does for
     `security_state`.
   - A row gets a `todo` only while the consumer is subscribed, so there is no false alarm while it is off.
2. **Contract registry:**
   - Set `consumers={"safety_triage": (1,)}` on the event.
   - Add `"safety_triage": ("ids_only",)` to `CONSUMER_CLASSES`.
   - Add the consumer's `ACCEPTS` to `platform_contracts/gate.py` `_code()["accepts"]`.
   - Re-snapshot `docs/contracts/events.json`.
   - In `tests/test_t15_p1_contracts.py`, the `want_c` consumer map now has an entry for `moderation.`.
3. **Lease slot:** add `"safety_triage": 1` to `platform_events/leases.py` `KINDS`. `ops pause --kind` takes its
   choices from `KINDS`. Pins to check: `tests/test_t13_p3_leases.py` and `tests/test_t13_p1_outbox.py`.
4. **Worker:** add a `triage_step` loop in `platform_events/worker.py` next to `projection_step`.
   - Gate it on the flag, `paused`, and `has_todo`.
   - When idle it may only read: REQ "idle consumer = zero writes", as in T13 Q-4.
   - Don't let it starve notices; the T14 Q-3 yield pattern is `notices_waiting`.
5. **Flag:**
   - Register `safety.triage` in `platform_flags/registry.py` with `_f(..., "Tribe 19", audience="test",
     notes={"surface": "server-only"})` and bump `REGISTRY_VERSION`, now 15. `tests/test_t13_p1_outbox.py:310` pins
     it.
   - Turn it on in preview with the audited CLI: `python -m modules.platform_flags.cli set safety.triage --scope ...
     --match preview --value on --operator ... --reason ...` (see `cli.py`, line 130 on). It stays off in production.
   - Note: `require_flag` refuses safety-class keys. If `safety.triage` must be in the safety class, read it the way
     `worker.projection_on` does (`evaluate` with a server Context), never through `require_flag`.
6. **The effect (REQ-133/134):**
   - One open case per subject: `case_<ULID>`, `rev`.
   - `severity = max` and `due_at = min(received_at + clock)` over the linked reports. Severity order: L and S0 above
     S1, S2, S3; decide where L sits and write it down.
   - An append-only `safety_case_versions` row for each change.
   - Link report → case with a compare-and-set on the report (for example `case_id` unset → set), so a replay finds
     the link and adds nothing.
   - Use a deterministic version `_id` (for example `<case>#<rev>`) so a replayed append is a duplicate-key no-op.
   - Unresolved reports are acknowledged with no case write.
7. **Ops:** `python -m modules.safety.ops queues` and a service function P3a will call. For each queue (L, S0, S1, S2,
   S3) it reports the open count, the oldest open age, the count due within 1 h and the count past due, IDs and
   counts only. Audit it like `identity/ops.py` (see its `erasure` area for the argparse and audit pattern).

## Proof patterns to reuse
- **kill -9 at each write point:** `tests/test_t15_p5_projection.py`, line 258, runs
  `python -m modules.platform_events.security_state --db <test db> --crash-at effect --crash-after N --ttl 1.5` as a
  subprocess, then resumes and compares. Give triage the same CLI with one crash point after every durable write:
  case create, version append, report link, receipt. Do 20 kills each (Q-6) and expect 0 duplicates.
- **Pause, scoped pause, DLQ and replay:** `tests/test_t14_p3_scoped_pause.py`, `tests/test_t14_p2_dlq.py` and
  `tests/test_t14_p1_replay.py`.
- **Report fixtures:** `backend/tests/test_t19_p1a_reports.py` has `member`, `campus_world`, `_post`, `run`,
  `_measure` and the erased fixture (`_due` + `erasure.run_pass`).
- **The 5,000 / 500 flood (JRN-99):** insert reports and events directly through `safety.store.submit` (the Q-3 test
  calls it that way), not over HTTP, so the default suite stays fast. Mark wall-clock tests `load_isolated`.

## Environment rules (unchanged)
- **Full suite:** `cd /app/backend && python -m pytest -q -p no:cacheprovider` takes about 15 minutes. Run one
  session at a time, and nothing CPU-heavy or written under `backend/` while it runs.
- **Before a suite:** run `mkdir -p /tmp/tribe8_measure`.
- **The suite rewrites evidence:** it overwrites `docs/evidence/tribe/phase-018/*/measure.json` and
  `phase-019/P1a/measure.json`. Restore them with `git checkout --` before committing.
- **Commits:** use pathspecs only. Don't touch `/app/memory` or `/app/frontend`.
