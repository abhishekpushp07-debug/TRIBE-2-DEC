# Tribe 15 P3 · CS-219 results (compatibility adapters)

Base: T15 P2 `7538420`. Freeze: `freeze.md`. Policy: `docs/events/restricted-policy.md`.

## What was built
- **Adapters (REQ-43)**
  - An older version reaches the current version only through an adapter registered as `(type, from_v -> to_v)`.
    Each adapter is pure and deterministic.
  - The registry now lists `old_versions`, which is `(0,)` for the four `identity.*` events.
  - The relay, the consumer and replay all adapt before they validate.
  - The gate adds three findings:
    - `adapter_missing`: a registered version has no path;
    - `adapter_invalid_output`: the output on a sample fails the current contract;
    - `adapter_nondeterministic`.
- **The `v0` choice.** It is the pre-registry shape: `{v: 0, event_id, type, entity_id, seq, at, origin}`.
  - The adapter renames `seq` to `rev` and sets `v: 1`.
  - It **drops `origin`**, a free-text note, so no free text enters an `ids_only` contract.
  - Missing `v` still means 1 (T14).
- **Missing scope or class means `restricted` (REQ-44)**
  - An event keeps a declared class only if it has both a `scope` and a `data_class` no broader than the contract's.
  - The class is recorded on the outbox row and on the receipt.
  - The policy reuses the T14 rules:
    - the watermark comes first;
    - a consumer acts on a restricted event only if `CONSUMER_CLASSES` allows it;
    - `security_notice` is allowed: its notice goes only to the owner's own main email and carries no event data;
    - **exports never include a restricted row.**
- **No adapter means `schema_refused` (REQ-45)**
  - The event is held with a diagnosis such as `no_adapter:identity.account_locked:v7->v1`, which holds no field
    values.
  - **Live consumer:** the receipt is `skipped`/`schema_refused` plus `diagnosis`, and a dead-letter entry appears
    in `ops dlq show`.
  - **Relay:** the event becomes a `relay:` dead-letter entry, reason `schema_refused`.
  - **Replay:** the dry run counts it as `schema_refused`, after `restricted`.
  - **Requeue:** `ops dlq requeue` is refused with `no_adapter` until a path exists.

## Measurements
| Check | Result | Target |
|---|---|---|
| **Q-5**: 100 fixed v0 fixtures, compared byte for byte as BSON | 0 mismatches. **0 broadened**: 100 / 100 are `restricted`, including 10 with a class but no scope and 10 with a scope but no class. | 0 broadened ✅ |
| **Q-8**: adapting plus validating, per event, over 1,000 events | p50 0.0051 ms, **p95 0.0053 ms**. The P1 validation-only figure is p95 0.0043 ms. | < 2 ms ✅ |
| **Q-9**: 200 events through the worker | p50 1.00 s, **p95 1.28 s**, 0 contract violations | 5 s ✅ |
| JRN-37: old events, live | v0 rows in the outbox, and v0 rows pending on their owner (the relay adapts them), are delivered at v1. The receipts are `data_class: restricted`, and `receipt_outcomes` excludes them (`excluded.class`). | ✅ |
| JRN-38: no adapter (v7) | Consumer, dry run and `ops dlq show` all carry the diagnosis with no values. A restricted entity's v7 row reports `restricted` first. Requeue is refused with `no_adapter`. | ✅ |
| **JRN-39**: crash proof | Replay of 200 v0 events, with 3 `kill -9` between the effect and the checkpoint, then resume. 200 sends; results `applied` 197 and `already` 3. **0 extra sends.** Fake provider. | 0 ✅ |
| Gate mutations | Removing an adapter gives `adapter_missing`. A bad output gives `adapter_invalid_output`, and a counter-based adapter gives `adapter_nondeterministic`. The P1 Q-2 mutations are still all caught. | ✅ |
| Earlier Q values | T14 and T15 P1/P2 Q tests are all green in the full run. | ✅ |

## Deviations
1. **A held (`schema_refused`) entry can be requeued once an adapter exists,** although its receipt is final. It is
   the one exception to T14 `final_receipt`. No effect ever ran for it, so a re-run can't duplicate.
2. **The relay now copies `v` onto the outbox row,** and adds `adapted_from` and `data_class` when it adapts an
   event. These are row metadata and outside the event contract.
3. **Unregistered types** still go to `contract_violation` at the relay (P1), not to `schema_refused`.

See `full_suite.md` for the freeze.
