# Tribe 19 · P1a: accept a safety report, backend (CS-133; REQ-119-REQ-127; D-63, D-72)

## Built
- **`backend/modules/safety/`** owns `safety_reports`:
  - `policy.py`: the `safety_policy v1` category table (severity and clock per category). It is a stub that P2 reads.
    Members can pick nine categories; `legal_order` is not one of them.
  - `store.py`: note rules, dedupe, limits, and the write together with its event.
  - `routes.py`: the two routes.
  - `migrations.py` has three indexes, which take the ledger from 32 to 35:
    - `safety.0001`: the `pending_events` index (the relay source);
    - `safety.0002`: the open-report dedupe index (partial unique on reporter + subject + category while open);
    - `safety.0003`: reports by reporter.
- **`POST /api/v1/reports`** (T11 `Idempotency-Key`, T12 problems): `201 {receipt_id: rpt_<ULID>, status, received_at}`
  with `Cache-Control: no-store`. It is the same answer, shape, headers and work for every target:
  - Every target goes through the same four lookups: handle → account, closing (which also covers erased), visible
    card, and "I blocked them". An unknown handle uses a stand-in ID.
  - Unknown, erased, closing and hidden targets, and members who blocked the reporter, are stored **unresolved**
    under an opaque `h:` key. They never open a case (JRN-94).
  - Someone the reporter blocked stays resolved (D-63, REQ-131), so the Blocked-accounts report still reaches
    moderation.
  - The refusals:
    - `422 report_self`
    - `422 report_kind_unavailable` (only `profile` exists)
    - `422 report_category_unknown`
    - `422 report_note_too_long`: over 500 code points after NFC and trim
    - `422 report_note_invalid`: control, format, private-use, surrogate or unassigned characters (Cc, Cf, Co, Cs, Cn); `\n` is allowed
    - `429 report_limit` with `Retry-After`, at 20 per rolling hour or 60 per rolling day
  - A dedupe hit (same reporter, subject and category while open) returns the same receipt and does not count
    toward the limit.
- **`GET /api/v1/reports/mine`** (T11 signed cursor): the reporter's own receipts only. It returns the state
  (received, in review or reviewed) and the dates, never the subject or the note.
- **Event:** `moderation.report_received` v1 is registered `ids_only`, producer `safety`, with no consumers. The
  envelope has no `todo` key, so it raises no pending alarm. It is written in the same update as the report, and
  `safety_reports` is a relay source.
- **Budget:** a new `safety` class with its own pool (16 concurrent, 5/s per actor, burst 60). The `priority` and
  `protected` classes are unchanged.
- **Flag:** `safety.reporting` is unchanged. `require_flag` refuses a safety-class key, so the routes have no flag
  guard, and reporting is always on.
- **`relationships/moderation.can_report`:** keeps its import path and now delegates to `safety.store.can_report`.
- **Ownership:** one allowlist entry, `platform_events->safety_reports`, for the relay, ops and restrictions,
  like every other outbox source. The contract, events and policy gates report no findings and nothing is
  bypassed.

## Measured (`measure.json`; in-process ASGI, the same harness as T18)
- **Q-1:** receipt p95 is **14.9 ms cold** (n 6) and **12.8 ms warm** (n 54). The Must is 400 ms.
- **Q-2 (oracle):** five target classes (real, blocked-by, closing, hidden, unknown) over 30 rounds each:
  - every body is 96 bytes, so the **byte difference is 0**, and the status, key set and headers are identical;
  - the **p95 spread is 3.47 ms** (Must < 20 ms).
- **Q-3:** **200 rounds** of 4 concurrent identical submits give **0 duplicates** and one receipt per round.
- **Q-10:** a 100-request report flood (5 accounts): **0 protected requests refused**, and the safety pool absorbed
  it (80 × 201, 20 × 429 `report_limit`). The protected p95 went from 2.46 to 11.35 ms in-process, because both
  lanes share one event loop. That is CPU contention, not admission. See the deviations.

## Tests
`backend/tests/test_t19_p1a_reports.py` has 8 tests:
- JRN-93: receipt, IDs-only event, My reports with paging.
- JRN-94 and Q-2.
- JRN-95: same key, new key, a different body (409 `idempotency_conflict`), overlap, B blocks A meanwhile, and A
  blocks B.
- JRN-96: refusals.
- JRN-96: limits, Retry-After and replay.
- Q-3, Q-1 and Q-10.

Pins updated for the approved route addition:
- the routes digest, now `sha256:aa469d0a…1511`;
- the route-table probe's served pairs;
- `added_routes`;
- the migration prefixes and the ledger count;
- the event-gate producer map.

## Checks on the final tree
- **Full suite:** 936 passed, 6 skipped.
- **Contract check:** findings `[]`. **Events gate:** `True []`. **Policy gate:** `[]`.
- **Read-only harness:** exit 0, hygiene clean (554 files).
- **OpenAPI:** `/api/openapi.json` serves both routes, and `docs/contracts/openapi.json` was refreshed with
  `contract snapshot`.
