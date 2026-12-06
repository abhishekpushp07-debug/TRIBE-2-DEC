# 0006 · Storage fallback: backend-proxied private reads, app grants, soft-delete
- Status: Accepted
- Date: 2026-12-03 (UTC)
- Deciders: builder E1; owner ruling "probe Emergent Object Storage, never fake it" (through root)
- Pocket / phase: Tribe 3 P4

## Context
- **Platform rule:** all uploads use **Emergent Object Storage** (reported, platform brief).
- **What its integration playbook says (reported):**
  - Authentication goes `EMERGENT_LLM_KEY` → `/init` → `X-Storage-Key`.
  - There are **no presigned URLs**: all access goes through the backend.
  - There is **no delete API**: deletion is a database soft-delete only.
- **What the probe observed:**
  - `EMERGENT_LLM_KEY` is absent from `backend/.env`, from the backend process environment, and from the platform-pushed secrets file (0 names).
  - Without a key, a read under `tribe-probe/<run>/` is refused with HTTP 400, and with an unknown storage key with HTTP 503. No bytes were served either way.
  - The playbook documents 404 for an unknown storage key, so 503 is a deviation.
  - Nothing was written, because no object could ever be deleted again (REQ-3).
- The `TIGRIS_*` client in `server.py` is unused baseline config with empty keys. It was left untouched.

## Decision
1. **Private reads go through the backend.** The API checks the actor and the database file record (`is_deleted`, owner, audience) on every read, then streams the bytes. Storage paths are never exposed to clients.
2. **Grants are app-issued, short-lived tokens checked by the API.** Same pattern as the probe tokens: SHA-256 stored, TTL, single-use or bounded-use. They replace presigned URLs, and revocation is instant.
3. **Deletion is a soft-delete flag.** It denies at the next request (0 s). Because the bytes remain with the provider, erasure and retention (DPDP) need either a provider deletion path or a periodic purge-by-overwrite. This is an open item for the storage pocket (Tribe 16).
4. **Enabling the key is an owner-approved config change.** It adds `EMERGENT_LLM_KEY` to the backend configuration in a storage pocket, outside Tribe 3. Then P4 is re-run with exactly one 1-byte object, whose undeletable residue is accepted in writing.

## Consequences
- Bytes for every file read pass through the API. Large media need a proxy with streaming and range support (Tribe 54–57).
- Until the key is configured, U-07 stays **Blocked**, with the missing name `EMERGENT_LLM_KEY`.
