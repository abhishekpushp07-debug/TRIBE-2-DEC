# Production deploy checklist

Run through this before every production deploy that turns on, or depends on, the items below. Values are entered
only through the platform's secure secrets card (Deployment panel -> Secrets), never in chat or committed files.

## Keys that must exist in production

| Secret | Needed by | Loss means | Procedure |
|---|---|---|---|
| `STORAGE_MASTER_KEY`, `STORAGE_MASTER_KID` (`prod-1`) | `platform.storage_uploads` and every later media feature (Tribe 16, D-56) | **every stored object is lost**: the wrapped data keys can no longer be opened | `docs/storage/key-management.md`: generate on a trusted machine, enter through the secrets card, **back up offline in two places before the first upload** |
| `FLAGS_SIGNING_KEY`, `FLAGS_SIGNING_KID` (`prod-1`) | signed `/api/v1/flags` (decision 0007) | clients stay on built-in defaults until a new key ships | decision 0007, open item |

## Checks

- [ ] **BLOCKING (T16-C1):** The storage master key is set in production and its offline backup is recorded
      (holder and date in the decision register, never the value). A deploy that turns on
      `platform.storage_uploads` or `platform.storage_reads` stops here until this box is ticked.
- [ ] `platform.storage_uploads` and `platform.storage_reads` stay **off** in production until their approval
      sheet says otherwise.
- [ ] No `*.preview.env` key file is relied on in production (they are loaded only in a positively identified
      preview).
