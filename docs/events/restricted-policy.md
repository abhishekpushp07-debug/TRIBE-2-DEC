# Restricted events and version adapters (T15 P3, CS-219; REQ-43..REQ-45)

## Adapters
- An older event version reaches the current contract only through an adapter. Each adapter is registered in
  `modules/platform_contracts/adapters.py` as `(type, from_v -> to_v)`, and is pure and deterministic.
- The relay, the consumer and replay all adapt first. The current check order is:
  1. the T14 restriction watermark;
  2. schema;
  3. class.
- **The gate** (`contract check`) fails on any of these:
  - `adapter_missing`: a registered old version (`old_versions`) has no path;
  - `adapter_invalid_output`: an adapter's output on its sample does not validate;
  - `adapter_nondeterministic`: two runs give different bytes.
- **Fixtures:** `backend/tests/fixtures/adapters/identity_v0.json` holds 100 fixed input/expected pairs, compared byte
  for byte as BSON.

## The `v0` choice
The pre-registry shape of the four `identity.*` events is:

    {"v": 0, "event_id", "type", "entity_id", "seq", "at", "origin"}

- `seq` was the old name of `rev`.
- `origin` was a free-text note.
- Old builds wrote no `scope` and no `data_class`.

The adapter renames `seq` to `rev`, sets `v` to 1, and **drops `origin`**. Free text is never carried into an
`ids_only` contract, and an unknown free-text value could hold a name.

## Missing scope or data_class means `restricted`
- An adapted event keeps a declared class only if it declared **both** a `scope` and a `data_class` that is no
  broader than the contract's. Otherwise it is `restricted`. A class alone or a scope alone is not enough.
- The relay records the class as the outbox row's `data_class`, and the consumer records it on the receipt.

## What `restricted` allows
| Path | Rule |
|---|---|
| Restriction watermark (T14 REQ-17) | Applies first, as always. A restricted entity's events are never acted on or reissued, in any class. |
| A consumer | It acts only if `registry.CONSUMER_CLASSES[consumer]` includes `restricted`. Otherwise the receipt is final `skipped`, reason `restricted_class`, and no effect runs. |
| `security_notice` | Allowed (`ids_only`, `restricted`). Its only effect is a fixed bilingual notice to the account's **own current main email**. It carries no event data, so nothing is disclosed to anyone else. |
| Exports (`ops export`) | **Never.** Every report allows `ids_only` only. A receipt or entry whose recorded `data_class` is `restricted` is excluded (`excluded.class`). |
| Replay | Same as the live consumer. Dry run, apply and resume all adapt first, then apply the same rules. |

## No adapter: `schema_refused`
1. **Diagnosis.** The event is held with a code naming the type, the version and the missing step, for example
   `no_adapter:identity.account_locked:v7->v1`. An unregistered type is named `unregistered`. No field value is
   kept.
2. **Live consumer.** The receipt is `skipped` / `schema_refused` with `diagnosis`. A dead-letter entry with the
   same diagnosis is shown by `ops dlq show`.
3. **Relay.** An event pending on its owner becomes a `relay:` dead-letter entry, reason `schema_refused`, with the
   diagnosis in `violations`.
4. **Replay.** The dry run counts it as `schema_refused`, after `restricted`.
5. **Requeue.** `ops dlq requeue` re-runs a held entry only once an adapter path exists. Until then it is refused
   with `no_adapter`. No effect ever ran for a held event, so a re-run can't duplicate one.
