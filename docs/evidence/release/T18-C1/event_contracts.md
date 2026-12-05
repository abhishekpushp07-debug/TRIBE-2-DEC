# T18-C1: event and policy contract snapshot (beside manifest.json)

`manifest.json` (manifest_version 1) has no field for the event or policy contracts. They are recorded here at the
cut's source commit, `df1c7e8eb6f52b25c39dbbdc3531239f8f1922cd`:

| File | sha256 | Same as T17-C1 |
|---|---|---|
| `docs/contracts/events.json`: the event registry snapshot and the contract gate's baseline. It adds `policy.relationship_changed` (T18 P1, IDs only), `identity.deletion_requested` and `identity.deletion_cancelled` (T18 P3a, the security-notice events, IDs only) | `sha256:7e524c87efa12edaa373a74336ecc642429e46cdcede56388b55068d191fc8aa` | no |
| `docs/contracts/direct_access_allowlist.json`: the reviewed cross-module collection access list. It adds `platform_events->relationships_blocks` (T18 P1) and `platform_events->identity_deletions` (T18 P3a): relay, ops and restrictions read and clear those outboxes | `sha256:a0572b4eacbf966abb2879010ea98da7c2dae1fe06e2eb960dde66d63fd016f9` | no |
| `docs/contracts/retirements.json`: no entries | `sha256:d27504af86e8e36930433b5856642923730587169ae72c85a74d8b42d4625b25` | yes |
| `docs/contracts/policy_allowlist.json`: the policy gate's allowlist | `sha256:1d34863b90fb96e50d9a1ecc2553fec7805cf0fb617f1377b1208aea38e5aeff` | yes |
| `docs/contracts/released/T18-C1.openapi.json`: this candidate's contract copy, byte-identical to `docs/contracts/openapi.json` | `sha256:a37016af6b9cf69813170c5058c03db1d24d68d69397867730de33386ff2e603` | n/a |

## Approved changes since T17-C1 (N-1)
- **Routes:** `route_digest` went from `sha256:899895d9…8b42` (42 routes) to the manifest's (48 routes). The
  only change is the 10 added operations, all approved:
  - `GET` and `POST /api/v1/blocks`, `DELETE /api/v1/blocks/{handle}`;
  - `GET` and `POST /api/v1/mutes`, `DELETE /api/v1/mutes/{handle}`;
  - `GET`, `POST` and `DELETE /api/v1/account/deletion`, `POST /api/v1/account/deletion/code`.
  No operation was removed.
- **Mobile `api-use.json`:** the T18 routes stay in `unchecked`, because the check against the N-1 (T17-C1)
  refuses them (10 `missing_operation` findings). They move into `uses` at T19.
- **Perf gate (D-67, D-70):** 3/3 green on the first attempt, with preview's workers paused (`E1-perf-gate`)
  and load per CPU 0.020, 0.096 and 0.133. See the manifest's `perf` section.
