# Tribe 15 P4 · CS-220 freeze

Base: T15 P3 `6179479` (accepted by root).

## Scope
- REQ-46..REQ-48 and JRN-40..JRN-42. The tests also cover root's P3 acceptance condition for requeueing a held
  entry.
- Paths: REQ-56/57 only:
  - `backend/modules/platform_contracts/`: the new `lineage.py`, and the direct-access findings in `gate.py`
  - `backend/modules/identity/public.py` (new): `main_email_for`
  - `backend/modules/platform_events/consumer.py`, which now uses identity's public lookup
  - `backend/modules/platform_events/ops.py`, which adds the `ops lineage` subcommand
  - `backend/tests/test_t15_p4_lineage.py`
  - `docs/contracts/direct_access_allowlist.json`
  - this evidence folder
- Not in scope: UI, routes, identity routes and identity responses.

## Fixed
- `routes_digest` is `sha256:640c1631…787fed`.
- The API contract gate gives `[]`. The event contract gate, which now includes direct access, also gives `[]`.
- Notice behaviour is unchanged: the same notice, the same preview refusal and budget, receipt `applied`, and no
  email in logs.
- Full runs used only the supported way (`backend/TESTING.md`), and preview is unpaused at the end.
