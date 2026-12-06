# Storage master key: provisioning, backup and rotation (Tribe 16, REQ-63, D-56)

Every stored object is encrypted with AES-256-GCM under its own fresh data key. The data key is wrapped by the
**storage master key** and held in Mongo `storage_assets` (`pinned.wrapped_key`, `pinned.nonce`, `pinned.kid`). The
provider only ever holds ciphertext (P0 proved it cannot delete, so this is also how erasure works: destroy the
wrapped key).

**Losing the master key loses every stored object.** Leaking it exposes every object whose wrapped key also leaks.
The key is never printed, logged, returned, committed, or written to evidence.

## Where the key comes from (`backend/modules/platform_storage/crypto.py`)

| Source | When | Notes |
|---|---|---|
| `STORAGE_MASTER_KEY` + `STORAGE_MASTER_KID` (environment) | always wins, in every environment | base64 of exactly 32 random bytes; the kid names it (for example `prod-1`) |
| `backend/storage_master.preview.env` (gitignored by `*.env`, mode 0600) | only when the backend is **positively preview** (`platform_flags.guard.environment() == "preview"`) | the same rule as the flags signing key (REQ-27): a deploy copies gitignored files into the image, so production and unknown environments never read it |
| neither | | uploads are refused with `503 storage_unavailable`; nothing is ever stored in clear |

The preview key was generated server-side in this container with
`python -m modules.platform_storage.crypto generate --kid preview-1`. The command writes the file with mode 0600,
refuses to overwrite an existing file, and prints only the path and the kid.

## Production provisioning (before `platform.storage_uploads` is turned on in production)

1. On a trusted machine with the repository, generate a fresh key into a new file outside the repository:
   `cd backend && python -m modules.platform_storage.crypto generate --out /secure/tmp/storage_master.prod.env --kid prod-1`.
   Never reuse the preview key.
2. Open the file once and enter its two values through the platform's secure secrets card (Deployment panel ->
   Secrets) as `STORAGE_MASTER_KEY` and `STORAGE_MASTER_KID`. Never paste them into chat, a ticket, a `.env` file
   that is committed, or a log.
3. **Backup (mandatory, before the first production upload):** store the same two values in two independent
   offline places the owner controls, for example the owner's password manager and a sealed printed copy. Record
   in the decision register who holds them and the date, never the values.
4. Securely delete the temporary file (`shred -u`).
5. Re-deploy. Check, without revealing the key: a production upload would no longer return
   `storage_unavailable` (only once the flag is turned on through its approval sheet).

## Rotation (later; the kid makes it possible)

- Every pinned revision records the `kid` that wrapped its data key, and `crypto.open_` refuses a kid it does not
  hold. Rotation means: add the new key as current (`prod-2`), keep the old one readable, re-wrap each data key
  (decrypt the wrapped key with the old master, encrypt it with the new one; the object itself is never
  re-uploaded), then retire the old master once no revision names it. A keyring for older kids is added in the
  pocket that first rotates. P1 holds a single key.

## What evidence may contain

- The kid (`preview-1`), counts, and the fact that a key is present. Never the key, the wrapped keys, the nonces,
  grants, or the storage session key.
