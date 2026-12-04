# Tribe 15 P5 · CS-221 results (read-model invalidation, newest privacy wins)

Base: T15 P4 `ea8df37`. Freeze: `freeze.md`.

## What was built
- **`projection.apply(proj, entity_id, rev, state, audience)` (REQ-49, REQ-50)**
  - **Newer only:** one compare-and-set per entity, with the stored rev in the filter. A lost first-insert race
    retries the same compare-and-set once. Replaying the same rev changes nothing.
  - **Restriction wins.** An update the watermark covers is refused, and so is any update whose own audience is
    `restricted`. Either way the row becomes restricted: its value fields are withheld (None), and the revs and
    `last_event_at` only move up.
  - **A restricted row is sticky.** A later broader update, older or newer, gives `kept_restricted`: the rev moves
    up and the values never come back. The final row is therefore the same in any delivery order.
  - **Immediate:** `ops restrict` calls `projection.on_restricted`, so the row is restricted at once.
  - **Revs are stored per family.** Identity's lock events carry `security_version` and its method events carry
    `identities_version`, so a row holds `rev.security` and `rev.identities`.
- **Projection `contracts_proj_security_state` (ids_only):** one row per account, holding `rev`, `locked`,
  `method_count`, `last_event_at`, `audience` and `restricted`.
  - `locked` comes from the newest lock-family event type.
  - `method_count` comes from `identity.public.method_count_for`, a count only.
  - No identity collection is read, and the P4 gate stays green.
- **Consumer `security_state`** (`platform_events/security_state.py`):
  - It is registered for the four `identity.*` events, accepts [1], and handles the classes `ids_only` and
    `restricted` (a restricted row is withheld).
  - It reuses the existing machinery: a lease (kind `security_state`, 1 slot), receipts published under the fence,
    the outbox `todo`, the kind pause, the `security_state@v1` scoped pause, and the DLQ (semantic failures and
    `schema_refused`).
  - It runs behind the signed flag `platform.contracts_projection`: on in preview through an audited environment
    rule, and off in production. While the flag is off, the relay does not subscribe it.
  - In the worker it is a third loop **at lower priority**. It runs only while no notice is waiting and yields
    between rows as soon as one is. `docs/events/connection-budget.md` is updated.
- **`ops projection rebuild --name security_state --operator --reason [--dry-run]` (REQ-51)**
  - It rebuilds from the outbox into a shadow collection, using the same `apply_event` as live, starting from
    every restricted entity.
  - It compares the shadow with live (counts and up to 20 entity IDs). It then swaps atomically
    (`renameCollection` with `dropTarget`), or on `--dry-run` drops the shadow.
  - It holds the consumer's lease throughout, so live application never interleaves with it.
  - Each run is audited in `contracts_proj_audit`. `@` is refused, and so is an unknown projection.

## Measurements
| Check | Result | Target |
|---|---|---|
| **Q-6**: 200 out-of-order deliveries, 20 entities, 8 restricted (4 by a newer old-version event, 4 by the watermark half-way), with broad older updates delivered after the newer restricted state | Outcomes: applied 51, stale 69, restricted 20, kept_restricted 60. **0 broadened, 0 mismatches** against the independent model. The rebuild dry run is equal; after the swap it is still equal and still 0 broadened. Rebuild 0.20 s. | 0 ✅ |
| **JRN-43** (the helper) | Broad rev 2 applied. rev 1 stale. rev 2 again stale. Restricted rev 3, then broad rev 2, then broad rev 9: still restricted, `locked` None, rev 9. Restricting via the watermark: the row is restricted at once, and a covered update is refused. | ✅ |
| **JRN-44** (the CLI) | The dry run is equal and does not swap. With one live row drifted: `different 1`, naming that entity, and live untouched. The swap fixes it, and the restricted entity stays restricted. `@` in the operator or the reason is refused, and so is an unknown name. 3 audit records, with no `@`. | ✅ |
| **kill -9** between the projection compare-and-set and the receipt; 3 kills (each after 40 effects), then resume | 600 events give 600 receipts, all applied, 0 open todo. **0 divergent** against the model, 0 broadened, and the rebuild dry run is equal. | 0 ✅ |
| **Idle consumer** (the real worker for 6 s, flags on, nothing to do) | 0 collections changed, and no `security_state` lease written. | 0 writes ✅ |
| **Q-9** with both consumers (the real worker, 200 real lock writes) | Notice p50 1.10 s, **p95 1.43 s**. Projection p50 2.02 s, p95 2.27 s. 0 contract violations. | 5 s ✅ |
| **Q-3** with both consumers (2,000 real lock writes in 20 bursts plus 500 poison) | Notice p50 3.12 s, **p95 4.43 s**. 500 poison rows dead-lettered. 2,000 projected (p95 10.9 s, after the notices: lower priority by design). | 5 s ✅ |
| Flag gate | Flag off: the outbox row's `todo` has no `security_state`. Flag on: it is `["security_notice", "security_state"]`. | ✅ |
| Earlier Q values | All T13, T14 and T15 P1–P4 tests are green in the full run. | ✅ |

## Deviations
1. **The rev is stored per family** (`rev.security`, `rev.identities`). Identity's two event families carry
   different version counters, so a single rev would not be comparable across them.
2. **Restriction is sticky in the projection.** A broad update newer than the watermark does not widen a
   restricted entity either; it only advances the rev. That is what "restricted entities stay restricted" needs.
   The T14 watermark itself is unchanged.
3. **The projection consumer runs at lower priority than the notices.** First runs had a notice p95 of 6.7 s with
   both consumers side by side. Under a surge the projection therefore lags, by design (p95 10.9 s in Q-3), while
   the notices keep the Must.
4. **No T14 hold reconcile for `security_state`.** Its effect is an idempotent, monotonic compare-and-set, so a
   held or stale attempt simply re-applies on the next claim. Nothing is lost and nothing can be duplicated.
5. **Preview backfill.** Rows relayed before the flag went on were never subscribed, so preview's live projection
   held 146 rows against 1,846 rebuilt. I ran one `ops projection rebuild` (swap) on preview, operator
   `E1-tribe15`, which is audited. The dry run after it is equal (1,846 = 1,846).
6. **Observation:** the T14 Q-3 test (`tests/test_t14_p2_dlq.py::test_jrn20…`) failed once in an isolated run
   with the projection off: p95 5.88 s, then 4.75 s on the re-run. It was not in a full run and it is not one of
   the two named flakes, but its Must is close to the edge on this machine.

See `full_suite.md` for the freeze.
