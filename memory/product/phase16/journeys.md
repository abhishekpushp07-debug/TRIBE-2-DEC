# Tribe 16 — Journeys

These are backend and API journeys only; there is no UI. P0 (JRN-49 to JRN-51) is done in `1369ff2`.

## P1 · Upload
- **JRN-52** (P1)
  - steps: A signed-in user reserves an `avatar` upload (image/jpeg, 2 MB), sends the bytes with the grant, and the asset is pinned.
  - expected:
    - The asset is `ready` with one revision, sha256 and size.
    - The object is stored encrypted at a unique path.
    - `storage.asset_ready` is in the outbox.
- **JRN-53** (P1, race)
  - steps: Replay the same grant after finalize. Then use an expired grant.
  - expected:
    - Both are refused.
    - The pinned revision is unchanged.
- **JRN-54** (P1)
  - steps: Upload a file whose type, size or magic bytes don't match, or one over the cap.
  - expected: It is refused with a clear problem, and nothing is pinned.
- **JRN-55** (P1)
  - steps: Start a slow upload while signing in.
  - expected: The upload uses its own body budget, and sign-in p95 is unaffected.

## P2 · Read
- **JRN-56** (P2)
  - steps: The owner asks for a read grant and then fetches the asset.
  - expected:
    - The original bytes come back, decrypted.
    - The response has `private, no-store`, `nosniff` and the right type.
    - Another user is refused.
- **JRN-57** (P2, race)
  - steps: Revoke the asset while a grant is outstanding, then use that grant.
  - expected:
    - It is refused.
    - New grants are refused.

## P3 · Reconcile
- **JRN-58** (P3)
  - steps: Leave a reservation past its deadline.
  - expected: The sweeper marks it `abandoned`, shreds the key and records the leftover bytes.
- **JRN-59** (P3, race)
  - steps: Upload in flight while the sweeper runs, and a late provider success arrives after abandonment.
  - expected:
    - The in-flight upload is not shredded.
    - The abandoned one is not revived.

## P4 · Cost
- **JRN-60** (P4)
  - steps: Exceed a per-user daily cap, then simulate a served-bytes anomaly.
  - expected:
    - `storage_paused` is returned for that purpose only, and the pause is audited.
    - Sign-in and text routes are unaffected.
    - Cost counters hold no user data.

## P5 · Storage loss
- **JRN-61** (P5)
  - steps: Make storage fail (fault injection) while uploads and reads are hammering, and sign in at the same time.
  - expected:
    - Uploads and reads fail fast with 503 `storage_unavailable` and Retry-After.
    - Sign-in p95 is within Q-8.
    - On recovery, traffic is readmitted gradually.

## P6 · Lifecycle
- **JRN-62** (P6)
  - steps: An asset passes its retention.
  - expected:
    - It is shredded and tombstoned.
    - Reads are refused.
    - It can't be decrypted.
- **JRN-63** (P6, race)
  - steps: An asset is due for disposal and is under a legal hold.
  - expected:
    - It is kept.
    - The mismatch opens an evidence case.
    - Releasing the hold lets disposal proceed.

## Regression
- **JRN-64** (regression)
  - steps: Run the full suite, both gates and the harness, and check the Expo smoke test.
  - expected:
    - All pass.
    - Earlier journeys still hold.
    - `routes_digest` changes only by the storage routes.
