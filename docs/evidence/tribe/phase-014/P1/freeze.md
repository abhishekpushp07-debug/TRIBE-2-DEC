# Tribe 14 P1 · CS-166 freeze (written before any edit)

Base: T13-C1 `73cf6b2` (Released). One commit.

## Scope (REQ-14..REQ-20, REQ-32, REQ-33; JRN-11..JRN-17; Q-1, Q-2, Q-5, Q-7, Q-8)
- **`platform_events/restrictions.py` (new): the per-entity restriction watermark, `events_restrictions` (D-48).**
  - The document is `{_id: entity_id, watermark, by, reason, set_at, audit[-20:]}`. An event is covered when
    `event.at <= watermark`.
  - The reason is a code. The operator name may not contain `@`.
- **`platform_events/replay.py` (new): a limited replay. There is no HTTP route.**
  - **Dry run:**
    - It writes a run to the isolated `events_replay_runs` view, and to nothing else (0 effects).
    - Each row's plan is one of `would_apply`, `already_applied` (a final receipt exists), `restricted` or
      `schema_refused`.
    - Rows still waiting in the live consumer's `todo` are left to the live consumer, and only counted.
  - **Bound:** 7 days or 10,000 events. Anything wider is refused with `window_too_wide` / `too_many_events`, and no
    run is created.
  - **Inspect, then apply:** `inspect` marks the run as inspected. `apply` is refused if the run is missing,
    uninspected, expired (1 hour) or done.
  - **Apply:** it runs under its own lease kind `replay` (1 slot). It applies only `would_apply` rows, through
    `consumer.handle`, and checkpoints after each row. A crash resumes from the checkpoint. Restrictions and final
    receipts are read again for every row.
  - **Own budget (REQ-19):**
    - A rate cap of `REPLAY_PER_S`.
    - It is shed first: it waits while the live consumer has open rows.
    - Its sends come out of the same preview notice budget.
    - It never runs inside a request.
- **`consumer.py` (live consume too, REQ-17 and REQ-18):**
  - A covered event becomes `skipped` / `restricted`. This is checked after the claim and again just before the
    provider call.
  - An unsupported event schema version (missing = 1, accepted = {1}) becomes `skipped` / `schema_refused`.
  - The scan projection includes `at` and `v`.
- **`leases.py`:** `KINDS["replay"] = 1`.
- **`ops.py`:**
  - `replay --dry-run|--inspect|--apply` and `restrict`.
  - `--fake-provider` and crash points are accepted on test databases only.
  - `pause`/`resume` now also refuse an operator name or reason that contains `@` (Q-7: audit records).
- **`migrations.py`:**
  - read adapters for `events_replay_runs` and `events_restrictions`;
  - index `platform_events.0003_index_outbox_at`, for the window scan.
- **Tests:** `tests/test_t14_p1_replay.py`. The slot lists in the P3 tests now include `replay`. The tester-owned
  ledger count is now 19.

## Not touched
- Routes, UI, `identity/`, the producer and the relay. `routes_digest` is unchanged, and identity answers are
  unchanged.
- P2 (DLQ) and P3 (scoped pause).
