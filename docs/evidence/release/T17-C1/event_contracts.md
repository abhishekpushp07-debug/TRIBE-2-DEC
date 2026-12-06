# T17-C1: event and policy contract snapshot (beside manifest.json)

`manifest.json` (manifest_version 1) has no field for the event or policy contracts. They are recorded here at the
cut's source commit, `786709adadd4fa7f3e1bd345ffccefafa97a649b`:

| File | sha256 |
|---|---|
| `docs/contracts/events.json`: the event registry snapshot and the contract gate's baseline. It adds `profile.changed` (IDs only, T17 P1) | `sha256:bcb5070ef71af9ee4e9ee89b063bdb0f76549fe66dc64add8d7ede5ca0c7c615` |
| `docs/contracts/direct_access_allowlist.json`: it adds `platform_events->profile_records` (relay, ops and restrictions read and clear the profile outbox, T17 P1) | `sha256:082ff8dcabde1b8717f35146320a23619948457ec85543ea6bd0d7253f309d46` |
| `docs/contracts/retirements.json` (no entries; unchanged) | `sha256:d27504af86e8e36930433b5856642923730587169ae72c85a74d8b42d4625b25` |
| `docs/contracts/policy_allowlist.json`: the policy gate's allowlist (new in T17 P1). P3 removed the T16 storage purpose-hook entries | `sha256:1d34863b90fb96e50d9a1ecc2553fec7805cf0fb617f1377b1208aea38e5aeff` |

At the cut, all of these gave no findings:
- `python -m modules.platform_api.contract check`: `"findings": []`, `"ok": true`. This covers the served contract
  against the snapshot, the mobile and web client files against N-1 = T16-C1, and the event gate.
- `python -m modules.platform_contracts.gate`: `"findings": []`.
- `python -m modules.policy.gate`: `{"findings": []}`.

## Approved routes_digest change
- **From:** `sha256:89f56c9c…0ac4` (T16-C1, 38 declared routes).
- **To:** `sha256:899895d9ab566845c4aaf74142f9aced5e26f7283a4c3e7dcd2a2d8b532c8b42` (T17-C1, 42 declared routes).
- **The difference is exactly the 6 profile operations on 4 paths, with no route removed or changed:**
  - `GET` and `PATCH /api/v1/profile/me`
  - `GET /api/v1/profiles/{handle}/card`
  - `GET /api/v1/profile/me/preview`
  - `POST` and `DELETE /api/v1/profile/me/avatar`
- Approved by root for T17-C1 (D-62).

## Lockfiles
- `backend/requirements.txt` `sha256:b07684722c3a908506b0c171a4dd4b5b1d469ed985081c9361b786cc181b7aec` now pins
  `pillow==13.0.0` (P3).
- `mobile/yarn.lock` `sha256:5cfc6ca6792cc8d081dc637208ead3f4a9a35abe15913860d1d505dbb38f2cfa` now includes
  `expo-image-picker` (P3).
- `frontend/yarn.lock` is unchanged from T16-C1.

## Web client file
- `docs/contracts/web-use.json` gains the 4 storage operations the web calls (17w) under `uses`. They are checked
  against N-1 = T16-C1, which serves them.
- It also gains the 5 profile operations under `unchecked`, because they are new in T17 and absent from the N-1:
  - They are checked against this snapshot instead, with 0 findings.
  - They move into `uses` once T17-C1 is the Released N-1.
- `frontend/scripts/__tests__/client-build.test.mjs` checks the full list again, `/api/...` paths included.

## Post-deploy human checks
`docs/ops/deploy-checklist.md` lists them: the native photo-permission flow on a real phone, a real Google sign-in,
and a real inbox email code.
