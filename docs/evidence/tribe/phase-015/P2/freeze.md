# Tribe 15 P2 · CS-218 freeze

Base: T15 P1 `c3fbfda` (D-53).

## Scope
- REQ-39..REQ-42 and JRN-34..JRN-36.
- Paths: REQ-56/57 only:
  - `backend/modules/platform_contracts/` (`exports.py`, `migrations.py`)
  - the `ops export` subcommand in `platform_events/ops.py`
  - `backend/tests/`
  - `.gitignore`, which adds `backend/exports/`
  - this evidence folder
- Not in scope: UI, routes, identity code and identity responses.

## Fixed
- `routes_digest` is `sha256:640c1631…787fed`, and the contract check has 0 findings.
- Every P1 and T13/T14 rule is kept.
- Export files are written only under the gitignored export directory, never into `docs/`. Evidence holds hashes
  and counts only.
- Full runs only the supported way (`backend/TESTING.md`), and preview is unpaused at the end.
