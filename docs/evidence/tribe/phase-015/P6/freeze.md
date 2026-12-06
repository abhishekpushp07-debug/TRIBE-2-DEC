# Tribe 15 P6 · CS-222 freeze

Base: T15 P5 `fbc5fba` (accepted by root, D-54).

## Scope
- REQ-52..REQ-55 and JRN-45..JRN-47, with Q-7 and Q-8.
- Paths: REQ-56/57 only:
  - `backend/modules/platform_contracts/`:
    - the new `versions.py` (deprecate, adoption, users, retire, recorded retirements);
    - `adapters.py`: a retired version with no adapter is held as `retired:<type>:v<V>`;
    - `gate.py`: `removed_without_retirement`;
    - `migrations.py`: `platform_contracts.0002_index_adoption`;
    - `exports.py`: export adoption.
  - `backend/modules/platform_events/`:
    - adoption notes in `consumer.py`, `security_state.py`, `relay.py` and `replay.py` (where the actor is
      `replay:<run>`);
    - `relay.waiting_for_version`;
    - `ops contract deprecate|adoption|retire` in `ops.py`.
  - `docs/contracts/retirements.json` (new, reviewed, empty), and `docs/contracts/events.json`.
  - `backend/tests/test_t15_p6_versions.py`.
  - The e1 ledger migration count goes from 20 to 21 (the new index migration).
  - This evidence folder.
- Not in scope: UI, routes, identity code and identity responses. `server.py` is untouched.

## Fixed
- `routes_digest` is `sha256:640c1631…787fed`, and both contract gates give `[]`.
- No version is retired on preview. `retirements.json` has no entries, and the registry keeps `old_versions` (0,).
- Full runs used only the supported way (`backend/TESTING.md`), and preview is unpaused at the end.
