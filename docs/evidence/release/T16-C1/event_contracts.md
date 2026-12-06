# T16-C1: event contract snapshot (beside manifest.json)

`manifest.json` (manifest_version 1) has no field for the event contracts, so they are recorded here at the cut's
source commit, `0c35626fb63d18a51c03581995d2fbb3bfe33847`:

| File | sha256 |
|---|---|
| `docs/contracts/events.json` (the event registry snapshot, the contract gate's baseline; adds `storage.asset_ready`, T16 P1) | `sha256:ce7368d09caa43223580d01ecc60975a5250017e62b3df4265d803794b4ceced` |
| `docs/contracts/direct_access_allowlist.json` | `sha256:14200ceba7b53fc896c567ab1e07607de51eaf8d3447fe011a546fbc1cdb5e18` |
| `docs/contracts/retirements.json` (no entries) | `sha256:d27504af86e8e36930433b5856642923730587169ae72c85a74d8b42d4625b25` |

`gate.findings()` gave `[]` at the cut, `platform_api.contract.gate()` gave `[]`, and
`python -m modules.platform_api.contract check` reported `"findings": []`.

## Approved routes_digest change
`sha256:640c1631…7fed` (T15-C1, 33 routes) → `sha256:89f56c9ca8e2ba92e0cfcaec170c14e5a421ca7e8839db7cf33123e14b560ac4`
(T16-C1, 38 routes). The difference is exactly the five flag-gated storage operations (`platform.storage_uploads`,
`platform.storage_reads`; both off in production), with no route removed or changed:
`POST /api/v1/storage/uploads`, `PUT /api/v1/storage/uploads/{upload_id}`,
`POST /api/v1/storage/assets/{asset_id}/read-grant`, `GET /api/v1/storage/media/{asset_id}`,
`POST /api/v1/storage/assets/{asset_id}/revoke`. Approved by root for T16-C1 (D-57).

## Production blocking item
`docs/ops/deploy-checklist.md`: the storage master key (set and backed up offline) is a **BLOCKING** check before
any deploy that turns on a storage flag.
