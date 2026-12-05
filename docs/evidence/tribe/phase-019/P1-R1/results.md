# Tribe 19 · P1-R1: every live account resolves (REQ-155, D-73; JRN-112 supersedes JRN-94)

## Changed
- **`safety/routes.py` `_subject`:** every target now goes through the same two lookups: handle → account, then
  the identity erase register (`identity.public.erased`).
  - `resolved = account exists and not erased`. Closing accounts, members hidden by audience and blocks in either
    direction all resolve to their subject.
  - Only an unknown handle, or an erased account, stays unresolved under the opaque `h:` key. An erased account's
    handle is retired and its profile is gone, so the handle resolves to nothing; or the register has it.
  - The receipt is unchanged and byte-identical for every class.
- **Dropped the closing, card and block lookups** from the report path, and removed `relationships.store.blocked_by`,
  which nothing uses now. `relationships/store.py` is back to its T18 shape.
- **Tests (`backend/tests/test_t19_p1a_reports.py`):**
  - JRN-94 is replaced by
    `test_jrn112_q2_every_target_looks_identical_and_only_unknown_or_erased_stay_unresolved`. It has seven classes:
    real, a member who blocked A, a member A blocked, closing, hidden by audience, **erased** and unknown.
  - The erased class is a synthetic erasure fixture built with the existing helpers: a deletion request, then
    `_due` from the T18 P3b-1 tests, then the real `erasure.run_pass`. The test asserts that the `identity_erasures`
    entry and the `profile_retired_handles` row exist.
  - In JRN-95, the report sent after B blocks A now resolves to B.

## Q-2 (`measure.json`, 30 rounds per class, in-process)
- Every body is 116 bytes, so the **byte difference is 0**, with the same status, key set and headers.
- p95 per class:

  | real | blocks me | I block | closing | hidden | erased | unknown |
  |---|---|---|---|---|---|---|
  | 5.86 ms | 5.56 ms | 5.47 ms | 5.80 ms | 5.53 ms | **5.56 ms** | 5.51 ms |

- The **spread is 0.39 ms** (Must < 20 ms).
- Resolution: real, blocks me, I block, closing and hidden are resolved to the subject. Unknown and erased are
  unresolved, with two distinct opaque keys and no resolved rows.

## Checks on the final tree
- **Full suite:** 936 passed, 6 skipped.
- **Contract check:** findings `[]`. **Events gate:** `True []`. **Policy gate:** `[]`.
- **Read-only harness:** exit 0, hygiene clean (557 files).
- **No change to:** routes, schemas, the OpenAPI snapshot or mobile.
