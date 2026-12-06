# T20-C1: event and policy contract snapshot (beside manifest.json)

`manifest.json` (manifest_version 1) has no field for the event or policy contracts. They are recorded here at the
cut's source commit, `225a8132e0f8671d9212e4e0fb4804d10064940e` (measured):

| File | sha256 | Same as T19-C1 |
|---|---|---|
| `docs/contracts/events.json`: the event registry snapshot and the contract gate's baseline | `sha256:de40706eb432847a6476450c382040f7f1953af1384f23041513bf9bd561b1bf` | yes |
| `docs/contracts/direct_access_allowlist.json` | `sha256:40fdd2e579c50769b5aa407cb615dedaf7e25c9e853f6689155859cf181d0c99` | yes |
| `docs/contracts/retirements.json`: no entries | `sha256:d27504af86e8e36930433b5856642923730587169ae72c85a74d8b42d4625b25` | yes |
| `docs/contracts/policy_allowlist.json`: the policy gate's allowlist | `sha256:1d34863b90fb96e50d9a1ecc2553fec7805cf0fb617f1377b1208aea38e5aeff` | yes |
| `docs/contracts/released/T20-C1.openapi.json`: this candidate's contract copy, byte-identical to `docs/contracts/openapi.json` | `sha256:dc5b8f66187d449e3e67d1cf08ed2152bcf8471a57180fab4457596869714b10` | no |

## Approved changes since T19-C1 (N-1) — measured
- **Routes:** 57 → 62 declared routes, `route_digest` `sha256:b0cee3c48faf40d7b490180163922cebfb6208d9baa80c0970bc2c28d6031064`.
  Against the released T19-C1 contract there are 0 breaking findings (`platform_api.contract.diff`), 0 removed operations and
  5 added: `GET /api/v1/safety/notices/mine`, `POST /api/v1/safety/appeals`, `GET /api/v1/safety/appeals/{case_id}`,
  `POST /api/v1/safety/appeals/{case_id}/decisions`, `POST /api/v1/safety/cases/{case_id}/evidence`.
  The queues response gains `escalated_p50` and `escalated_p80`, and the case read gains `due_at_ist` and `legal`
  (additive).
- **Events:** no new event types. The event gate gives `{"findings": [], "ok": true}`, and the policy gate gives `{"findings": []}`.
- **Workers:** a new kind, `safety_deadlines` (T20 P3a-2), is in `platform_events.leases.KINDS`. The perf gate
  paused all 9 kinds.
- **Schema:** 44 migrations, all `completed` and verified, with an empty plan.
- **Mobile api-use:** the Tribe 20 routes stay `unchecked` until Tribe 21's H1 (D-95).

## Perf (D-70, D-85, D-95) — measured
On the first candidate run there were 3 of 3 passes, with all 9 worker kinds paused and resumed in `finally`. The load per CPU before each pass was 0.051, 0.127 and 0.115, and each pass gave
`4 passed`. Record: `docs/evidence/release/T20-C1-perf-20261206T114042Z.json`.

The run then refused to write the manifest, because the platform had rewritten `.emergent/stripped_env_names`
(tracked) during the passes. That file was committed (`225a813`, no served code changed since `aafa9b2`), and the
manifest was built from the recorded 3/3 perf result without a second perf attempt (`candidate.build(..., perf=record)`,
the same dict `perf.gate` returns).
