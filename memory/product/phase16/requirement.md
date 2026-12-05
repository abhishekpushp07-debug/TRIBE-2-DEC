# Tribe 16 — Object storage authority

- **Phase version:** phase-16
- **Overall goal:** All uploads go through **Emergent Object Storage**, and our backend controls every byte.
  - Upload and read rights are purpose-bound, short-lived, app-issued grants.
  - Originals are private, encrypted at rest with one key per object.
  - Erasure works by destroying that key (crypto-shredding), because the provider cannot delete.
  - Abandoned uploads are reconciled.
  - Cost is attributed and capped.
  - Text keeps working when storage is down.
  - Retention and legal holds decide disposition.
- **Pocket cards:** `plan/tribe/pockets/tribe-016.md`, CS-175 to CS-180.
- **Owns:** `backend/modules/platform_storage/`. It is a **shared contract**: avatars (Tribe 17), posts and media later.
- **Starts from:** T16 P0 `1369ff2`, on top of T15-C1.
- **Decisions:**
  - `docs/decisions/0006-storage-proxy-grants-soft-delete.md`
  - D-56 in the register, the Tribe 16 design
- **Proven facts (P0, `docs/storage/emergent-object-storage.md`):**
  - Put, get and list work. List is capped at 1,000 objects with no paging.
  - These are not supported: delete, signed URLs, conditional writes, versioning, range reads and multipart.
  - Writing to the same path silently overwrites it.
  - There is no size limit.
  - A bad storage key gives 503, so check health with `/init`.
  - Put p95 is about 200 ms at 100 KB and about 600 ms at 5 MB.
  - About 2% of puts time out under 8 concurrent writers.
- **No UI in this phase.** The first product consumer is the avatar, in Tribe 17. The new routes are flag-gated: on in preview, off in production.

**Pockets, one commit each:**
- **P1** · CS-175 · Narrow upload authority: reserve → upload → verify, encrypt and pin
- **P2** · CS-176 · Protected read access with short-lived grants and instant revocation
- **P3** · CS-177 · Reconcile incomplete uploads
- **P4** · CS-178 · Cost attribution, caps and anomaly pause
- **P5** · CS-179 · Storage loss: reduced mode, text keeps its budget, no stampede on recovery
- **P6** · CS-180 · Lifecycle, retention, legal hold and crypto-shred disposition

## Functional requirements

### Common
- REQ-62 [always] The system shall store each object at a unique, immutable path `tribe/a/<asset_id>/<rev>-<random>`. It never writes the same path twice, and it never exposes paths to clients.
- REQ-63 [always] The system shall encrypt every object with AES-256-GCM, using a fresh data key per object.
  - The data key is wrapped by a storage master key read from the environment, which is never logged.
  - The wrapped key is held in Mongo `storage_assets`.
  - Destroying the wrapped key is the erasure.
- REQ-64 [always] The system shall keep Mongo as the authoritative index (`storage_assets`, `storage_grants`, `storage_audit`). It never relies on provider list for correctness.

### P1 · Upload authority (CS-175)
- REQ-65 [event] When a signed-in user reserves an upload for a registered purpose (first purpose: `avatar`), the system shall check the purpose's content-type allowlist and size cap and that the user is within quota. It then returns an upload id and a single-use upload grant, valid for 10 minutes, bound to the user, purpose, declared size and content type.
- REQ-66 [event] When the client sends the bytes with that grant, the system shall stream them and enforce the exact declared size.
  - It checks that the magic bytes match the declared type and computes sha256.
  - It encrypts the bytes and puts them, retrying transient failures with jitter.
  - It then pins exactly that revision as `ready`, in one compare-and-set.
- REQ-67 [unwanted] If a grant is replayed, or an old grant is used after the upload is finalized or after it expires, then the system shall refuse it, and the pinned revision stays unchanged.
- REQ-68 [always] The system shall give upload bodies their own body budget, separate from the T11 5-second body deadline. The budget is sized for the purpose cap on a slow mobile link, and slow uploads must not occupy the protected sign-in and security slots.
- REQ-69 [always] The system shall emit `storage.asset_ready` through the T13 outbox with IDs only, registered in the T15 registry.

### P2 · Protected access (CS-176)
- REQ-70 [event] When an authorised actor asks to read an asset, the system shall check current ownership, purpose audience rules (in this phase, the owner only), the `ready` status and that the asset is not restricted or held. It then issues a read grant that lasts 60 seconds and is bound to that asset and actor.
- REQ-71 [event] When the read grant is presented, the system shall stream the decrypted bytes with `Cache-Control: private, no-store`, `nosniff` and the stored content type.
- REQ-72 [unwanted] If an asset is revoked or restricted, then the system shall deny new grants and refuse every outstanding grant at its next use, with 0 seconds of residual access. It records the measured residual limits, such as client memory or open streams, in docs.

### P3 · Reconcile incomplete uploads (CS-177)
- REQ-73 [state] While a reservation is past its deadline and has no pinned revision, the system shall move it to `abandoned`, shred its data keys and record the bytes left behind.
- REQ-74 [unwanted] If a reconcile pass meets an upload that is still in flight within its grant window, then the system shall never shred it. A provider "success" on a put after abandonment never revives it.
- REQ-75 [always] The system shall keep a case `pending` until Mongo confirms the shred, and run the sweeper under a T13/T14 lease with an idle state that writes nothing.

### P4 · Cost (CS-178)
- REQ-76 [always] The system shall attribute bytes stored, bytes put, bytes served and requests by purpose and day, with no user data.
- REQ-77 [unwanted] If a daily cap is exceeded, per user or globally per purpose, or a spend anomaly is detected (served bytes more than 3× the 7-day baseline), then the system shall pause new uploads or reads for that purpose with a clear `storage_paused` problem. It audits the pause and gives text features no paused state.

### P5 · Storage loss (CS-179)
- REQ-78 [state] While storage is unhealthy (a circuit breaker on errors and timeouts, with health checked via `/init`), the system shall fail media reads and uploads fast with `503 storage_unavailable` and `Retry-After`. Every text and control route keeps its budget and latency.
- REQ-79 [event] When storage recovers, the system shall readmit traffic gradually (half-open with jitter), with no retry stampede.

### P6 · Lifecycle and holds (CS-180)
- REQ-80 [always] The system shall give each purpose a retention rule. Disposition is crypto-shred plus tombstone, never an ad hoc irreversible step.
- REQ-81 [unwanted] If an asset is both due for disposal and under a legal hold, then the system shall keep it. Holds are scoped, need an operator and a reason, and are audited. A mismatch opens an evidence case.
- REQ-82 [always] The system shall let an operator inspect assets, holds and shred records through `ops storage …`, without showing bytes or user data.

### Boundaries
- REQ-83 [always] The system shall change only:
  - `backend/modules/platform_storage/`
  - its routes under `/api/v1/storage/*`, flag-gated
  - registry and contract entries for the new routes and events
  - migrations
  - `backend/tests/` and `docs/`
- REQ-84 [always] The system shall leave existing routes, identity responses and the mobile and web apps unchanged. `routes_digest` changes only by the new storage routes, and the contract update is approved.

## Quality requirements
```
Q-1  Tag: Security.GrantReplay
     Scale: successful writes with a replayed, expired or post-finalize grant
     Meter: 200 attempts
     Must: 0
     Plan: 0
Q-2  Tag: Security.TypeSpoof
     Scale: accepted files whose magic bytes do not match the declared type
     Meter: 50 fixtures
     Must: 0
     Plan: 0
Q-3  Tag: Privacy.Revocation
     Scale: bytes served after revoke via any outstanding grant
     Meter: 100 grants revoked mid-life
     Must: 0
     Plan: 0
Q-4  Tag: Privacy.AtRest
     Scale: stored objects readable as plaintext from the provider
     Meter: sample 100
     Must: 0
     Plan: 0
Q-5  Tag: Privacy.Shred
     Scale: shredded assets that can still be decrypted or served
     Meter: 100
     Must: 0
     Plan: 0
Q-6  Tag: Speed.Upload
     Scale: p95 ms to reserve + upload + pin a 2 MB avatar on preview
     Meter: 30 runs
     Must: 3000
     Plan: 1500
Q-7  Tag: Speed.Read
     Scale: p95 ms grant + first byte for a 2 MB asset
     Meter: 30 runs
     Must: 800
     Plan: 400
Q-8  Tag: Isolation.TextUnderStorageLoss
     Scale: p95 change in sign-in/email request while storage is failing and uploads are hammering
     Meter: 200 calls
     Must: +20 ms
     Plan: +5 ms
Q-9  Tag: Safety.Reconcile
     Scale: in-flight uploads shredded by the sweeper
     Meter: 100 races
     Must: 0
     Plan: 0
Q-10 Tag: Safety.Hold
     Scale: held assets disposed
     Meter: 100
     Must: 0
     Plan: 0
```
