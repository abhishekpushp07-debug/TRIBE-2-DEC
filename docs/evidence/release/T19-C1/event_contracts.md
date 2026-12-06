# T19-C1: event and policy contract snapshot (beside manifest.json)

`manifest.json` (manifest_version 1) has no field for the event or policy contracts. They are recorded here at the
cut's source commit, `1c23afc12baed60e8e8572d582978265c6f780b9` (measured):

| File | sha256 | Same as T18-C1 |
|---|---|---|
| `docs/contracts/events.json`: the event registry snapshot and the contract gate's baseline. It adds `moderation.report_received` (T19 P1, IDs only) and `moderation.action_applied` (T19 P3a-2, IDs only); nothing removed | `sha256:de40706eb432847a6476450c382040f7f1953af1384f23041513bf9bd561b1bf` | no |
| `docs/contracts/direct_access_allowlist.json`: adds `platform_events->safety_reports` (T19 P1) and `platform_events->safety_cases` (T19 P3a-2); nothing removed | `sha256:40fdd2e579c50769b5aa407cb615dedaf7e25c9e853f6689155859cf181d0c99` | no |
| `docs/contracts/retirements.json`: no entries | `sha256:d27504af86e8e36930433b5856642923730587169ae72c85a74d8b42d4625b25` | yes |
| `docs/contracts/policy_allowlist.json`: the policy gate's allowlist | `sha256:1d34863b90fb96e50d9a1ecc2553fec7805cf0fb617f1377b1208aea38e5aeff` | yes |
| `docs/contracts/released/T19-C1.openapi.json`: this candidate's contract copy, byte-identical to `docs/contracts/openapi.json` | `sha256:e74d9d4ae40ccd2313d7c08fe32dd81fe9904dce337083fa08507a9efc1006a3` | no |

## Approved changes since T18-C1 (N-1) — measured
- **Routes:** `route_digest` `sha256:424e3c54466a2cf1bcf04d4653db8c70a75c5beb7417048f59c730f665713332`; against the
  released T18-C1 contract 0 breaking findings, 0 removed operations, 9 added: `POST /api/v1/reports`,
  `GET /api/v1/reports/mine`, `GET /api/v1/safety/staff/me`, `GET /api/v1/safety/queues`, `POST /api/v1/safety/claims`,
  `POST /api/v1/safety/claims/{case_id}/renew`, `DELETE /api/v1/safety/claims/{case_id}`,
  `GET /api/v1/safety/cases/{case_id}`, `POST /api/v1/safety/cases/{case_id}/actions`.
- **Mobile `api-use.json`:** the 9 T19 operations stay in `unchecked` (the check is against N-1, T18-C1); they move
  into `uses` at T20.
- **Perf gate (D-67, D-70, D-84):** 3/3 green on attempt 3, preview's workers paused (all 8 kinds, `E1-perf-gate`),
  load per CPU 0.099, 0.168, 0.213; per-test results in the manifest's `perf` section and
  `../T19-C1-perf-20261206T040422Z.json`.

## Attempts — measured
- Attempt 1 (`T19-C1-attempt-1.md`) and attempt 2 (`T19-C1-attempt-2.md`) were refused by the perf gate on pass 1
  (Q-3 notice lag). Diagnosis: `T19-C1-diagnosis.md`, `T19-C1-q3-ab.md`, `T19-C1-env.md`; cause and fix:
  `T19-PERF-1.md` (the events worker's client, commit `a961509`).

## Q-10 (D-81: accepted for T19; measured once against the live server, attempt 1)
- Priority-lane p95 unflooded 48.0 ms; flooded by 32 report streams at 2× the safety cap of 16: 107.2 ms.
- Must (< 500 ms) met. Plan (within 10%) not met (2.23×): **open item** for Tribe 20.
