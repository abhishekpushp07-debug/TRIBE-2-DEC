# Storage read access and its residual limits (Tribe 16 P2, CS-176; REQ-70..REQ-72; Q-3)

## The flow
1. `POST /api/v1/storage/assets/{asset_id}/read-grant` (signed in, `protected` class) returns
   `201 {read_grant, expires_at, max_uses, content_type, size}`. The caller must pass the purpose's audience rule
   (`purposes.AUDIENCE`; `avatar` is the owner only in this phase), and the asset must be `ready`, not revoked, not
   held, and not covered by a T14 restriction watermark on its owner or on itself.
2. `GET /api/v1/storage/media/{asset_id}` with `X-Read-Grant: <grant>` (signed in, own `media` class) returns the
   decrypted bytes.
3. `POST /api/v1/storage/assets/{asset_id}/revoke` (owner) revokes it; `reads.revoke(d, asset_id, "system")` is
   the system path (later: moderation, erasure).

All three are behind `platform.storage_reads`: on in preview, off in production.

## Grant rules
- **Lifetime 60 s, at most `MAX_USES = 3` uses:** one view, one network retry and one re-render (an image component
  that mounts twice). Each use is counted in one compare-and-set, so a fourth use is refused even when two arrive
  at the same moment.
- **Bound** to the asset, its pinned revision (a later revision refuses an older grant) and the actor (a different
  session presenting it is refused). Stored only as its sha256.
- **In a header, not the path:** the backend's access log records every request path, so a grant in the path would be
  written to logs. The grant is useless without the actor's own session in any case.
- **No oracle:** a missing asset, someone else's asset, a revoked, restricted or not-ready asset, and a missing,
  wrong, expired, used-up or revoked grant all answer the same canonical 404 (`{"type", "title": "Not Found",
  "status": 404, "instance"}`, the D-33 shape of an unknown route). Signed out is `401`.

## Sending bytes
- The ciphertext (at most 5 MiB, the largest purpose cap) is fetched whole and decrypted with AES-256-GCM.
  Decryption verifies the tag before it returns, so no unauthenticated byte ever exists in the response.
  Buffering is deliberate at this size; a streaming design (chunked AEAD) is for large media later (Tribe 54-57).
- Then the sha256 of the plaintext is checked against the pinned revision. A failure of either check is a
  `503 storage_unavailable`, audited as `read_refused` / `integrity`, and nothing is sent.
- **Checked three times:** at the grant, at the use, and once more as the last step before the response.
- **Headers:** `Cache-Control: private, no-store`, `X-Content-Type-Options: nosniff`, the stored content type, and
  `Content-Disposition: inline; filename="<purpose>-<asset_id>.<ext>"`. No path, key or nonce appears anywhere.

## Revocation: what is guaranteed (Q-3: 0 bytes)
- After an owner or system revoke, or a restriction watermark covering the asset, new grants are denied and every
  outstanding grant is refused at its next use. Measured: 100 grants used once, then revoked mid-life (50 by owner
  revoke, 50 by the owner's watermark), then used again: 100 canonical 404s and **0 bytes served**. A revoke or
  restriction landing between the fetch and the send (10 injected races) also sends nothing.
- A watermark needs no storage write: it is read live from `events_restrictions` at every grant and every use.

## Residual limits (what revocation cannot reach)
| Where | What a client could still hold | Bound |
|---|---|---|
| A response already past the last check | the rest of that one response, still arriving | at most the asset's size (5 MiB for `avatar`). The last check is a single Mongo read immediately before the response is handed to the server (well under 10 ms in tests); after that the bytes are on the wire. On a slow link a 5 MiB body can take about 100 s to arrive, and it is not cut short |
| Client memory | the decoded image held by the app while it is shown, and the image component's in-memory cache | until the app evicts it or restarts; at most one copy per asset viewed. `no-store` forbids HTTP and disk caches, but cannot reach app RAM. Tribe 17 should set the image component to a memory-only cache (no disk cache) and drop it on sign-out |
| HTTP caches and proxies | nothing, for compliant caches | `private, no-store`: shared and private caches must not store it |
| Screenshots and saves | anything the user captured while allowed | outside any system's reach; revocation stops future access only |
| The provider | the ciphertext, permanently (P0: no delete) | unreadable without the wrapped data key; erasure destroys that key (crypto-shred, P6) |
