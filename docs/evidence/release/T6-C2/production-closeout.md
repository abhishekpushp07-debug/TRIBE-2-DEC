# T6-C2 · Production close-out: SUPERSEDED by `../T6-C3/production-closeout.md`

T6-C2 has no hash of the declarations file, so close-out would report drift for it. Use T6-C3.

<!-- original text kept below for the record -->

# T6-C2 · Production close-out: prepared, NOT run (REQ-17)

Run this after the owner's next deploy, from the preview pod:

```bash
cd /app/backend && /root/.venv/bin/python -m modules.platform_release.closeout --id T6-C2 --target <PRODUCTION_URL> --label production
```

- **Output:** it prints JSON, then `Released` or `Pending: <reason>; …` on stderr. It records `docs/evidence/release/T6-C2/closeout-production-<UTC>.json`.
- **Exit codes:** 0 is Released; 1 is Pending.
- **Released needs all of these:**
  - **Commit:** production serves `/api/v1/release`, and its commit is T6-C2's commit or a later document-only commit.
  - **Manifest ID:** `T6-C2`.
  - **Flags registry:** version 2 with the manifest digest.
  - **Schema paths:** exactly `/api/`, `/api/status`, `/api/v1/flags`, `/api/v1/release`.
  - **Negative check:** `/api/v1/flags/test/guarded` answers the problem+json 404.
- **Expected first-run risks:**
  1. **Commit `unknown`.** The deployed image may not ship `.git`, so the commit reads `unknown`. The result is then `Pending: drift: serving commit unknown`, and the fix is a deploy-time `RELEASE_COMMIT` (decision 0008, known limits).
  2. **Undeployed code.** A production build older than Tribe 6 has no `/api/v1/release`: `Pending: drift: /api/v1/release unavailable`.
- **Unsigned flags are not a blocker.** Production flags are unsigned (`signed: false`, decision 0007). Close-out reads only the registry version and digest from the payload, so this does not block it.
