# Tribe 15 P1 · CS-217 results (event schema registry)

Base: T14-R1 `0bdfb0d` on T14-C1. Freeze: `freeze.md`.

## What was built
- **`backend/modules/platform_contracts/registry.py` (REQ-34, REQ-35, REQ-38):** the code registry. Each type
  records:
  - its version and producer;
  - its `data_class`: `ids_only`, `internal` or `restricted`;
  - its ordering (`entity_id`, `rev`) and its retention in days;
  - typed fields with maximum sizes;
  - the versions each consumer accepts.

  The four `identity.*` events are registered at version 1, producer `identity`, `ids_only`, 90 days, consumer
  `security_notice` accepting `[1]`. Their fields are `event_id` (evt_ULID, 30 B), `type` (a registered type, 32 B),
  `entity_id` (an owner ID, 32 B), `rev` (int), `at` (datetime) and `v` (int, optional; missing means 1). The
  existing shape validates unchanged. Field types allowed in `ids_only` are IDs, a registered enum, int and datetime
  only. A field name that suggests an email, a name, a code, a token, an IP or raw text is refused.
- **`gate.py`, the CI gate (REQ-36, REQ-38):** `platform_api.contract.gate()` now also returns the event findings
  (`kind: event_contract`). So the same `python -m modules.platform_api.contract check`, and the candidate cut that
  refuses on any finding, run it. `check` also prints the per-type report: metadata, worst-case size, the 512 B
  limit and the consumer count. The named finding codes are:
  - `contract_incomplete`, `forbidden_field` and `oversize`;
  - `unregistered_type` and `unregistered_field`, read from `producer.TYPES` and `EVENT_KEYS`;
  - `consumer_unregistered` and `consumer_incompatible`, read from `relay.SUBSCRIPTIONS` and `consumer.ACCEPTS`;
  - against the snapshot `docs/contracts/events.json`: `removed_type`, `removed_field`, `field_type_changed`,
    `version_downgrade` and `data_class_broadened`.
- **Runtime (REQ-37):** the relay validates every pending event before it copies it.
  - A violating event is not copied. It becomes one `events_dlq` entry: consumer `relay`, reason
    `contract_violation`, the finding codes (field names at most), and the event and entity IDs only if they are
    well-formed. The type is kept only if it is registered. **No field value is stored or logged.**
  - It is cleared from pending, so it doesn't loop. An event with no string `event_id` is cleared too.
  - `ops dlq requeue` refuses it (`contract_violation`); discard is the operator's path.
  - The owner's write committed long before the relay ran, so it is never affected.

## Measurements
| Check | Result | Target |
|---|---|---|
| **JRN-30**: gate on the current code | 0 findings. 4 types reported, each worst case **177 B** of 512, **1** consumer. The full `contract check` is `ok`. | ✅ |
| **Q-2**: 10 mutation fixtures | Raw-text field, email field and IP field each give `forbidden_field`; then `unregistered_type`, `unregistered_field`, `oversize`, `consumer_incompatible` (v2 against accepts `[1]`), `consumer_unregistered`, `removed_field` and `data_class_broadened`. **0 missed.** A seeded unregistered type also fails `contract.gate()`, which the release cut uses. | 0 ✅ |
| **Q-1**: registered fields that can hold personal data or free text | 0 (gate check). The JRN-33 runtime scan finds no address, no raw text and no `@` in the DLQ entries or the logs. | 0 ✅ |
| **JRN-33**: runtime | 3 violations: an embedded email and raw note, an unregistered type, and a missing `event_id`. All 3 were dead-lettered as `contract_violation`; none reached the outbox and nothing loops. The other entity's valid event was delivered, and the user's lock had committed. A requeue is refused. | ✅ |
| **Q-8**: validation per event (1,000 events) | p50 0.0041 ms, **p95 0.0043 ms**, p99 0.0063 ms | Must 2 ms, Plan 0.5 ms ✅ |
| **Q-9**: lag over 200 events (worker process, default pool) | p50 1.04 s, **p95 1.33 s**, 0 violations | Must 5 s, Plan 2 s ✅ |
| T14 re-check | Q-1 215 restricted, 0 reissued. Q-2 0 extra sends. Q-5 sign-in +0.43 ms. Q-8 lag 0.93 s. Q-4 0 / 5 calls. Q-3 healthy p95 4.42 s. Q-6 0 late publishes. Pool: sign-in +0.78 ms. | ✅ |
| T13 re-check | Q-1: 1,100 events, 7 kills, 0 lost, 0 duplicated. Q-5: producer +0.55 ms / +0.51 ms. | ✅ |

## Deviations
1. **Q-8 is timed on `registry.validate()` itself**, the only work the relay adds per event, over 1,000 real event
   dicts. It is not a relay-pass difference, because MongoDB round-trip noise is orders of magnitude larger than the
   measured 4 µs.
2. **`producer.with_event` still raises on an unregistered type, as in T13.** That is a programming error caught by
   tests, before any write. REQ-37's runtime path covers everything that reaches pending.
3. **The snapshot `docs/contracts/events.json` is new.** It is the baseline for the compatibility findings. It is
   regenerated only with `python -m modules.platform_contracts.gate snapshot`, which refuses while there are
   findings.

4. **One `e1_tests` fixture was edited, outside the REQ-56 path list.**
   - `test_tscheck_t13_jrn3_kill9_relay.py` built owner IDs as `acc_tscheck<hex8>`. The registry's `entity_id`
     type correctly refuses that, because a real owner ID is `acc_` + ULID.
   - The fixture now builds real-shaped IDs. No assertion changed.
   - I kept `entity_id` strict rather than loosening it, because a loose ID pattern could carry a name.

## Freeze (final tree)
See `full_suite.md`.
