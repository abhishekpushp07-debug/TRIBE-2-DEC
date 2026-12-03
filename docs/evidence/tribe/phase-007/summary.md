# Tribe 7 · Integration seams and provider registry: summary

Labels: **observed** = this phase's runs, 2026-12-03 (UTC), preview pod. **Reported** = root's rulings.

| Pocket | Commit | Evidence |
|---|---|---|
| P0 Tribe 6 carry-overs | `056b13f` | decision 0008 amendment, `../pockets/T7/freeze.md` |
| P1 provider registry | `a01ce94` | `p1-registry.md` |
| P2 verified webhooks | `466a75e` | `p2-webhooks.md`, `q2-webhooks.json` |
| P3 credential rotation, degraded start | `a32185b` | `p3-credentials.md` |
| P4 outbound client wrapper | `342ee18` | `p4-client.md`, `q3-fallback.json`, `q4-single-flight.json` |
| P5 kill switch and custody | `07bd99e` | `p5-kill-switch.md`, `p5-custody-preview.json` |
| P6 AItools Tools row | `d31570b` | `p6-aitools-link.md`, `screenshots/t7-tools-row.jpeg` |
| Docs, candidate T7-C3 | `287e4b0`, `f4a5c2a`; test fix and T7-C3 + this evidence commit | decision 0009, `../../release/T7-C3/` |

## Quality requirements [observed]
- **Q-2 · Webhooks:** 500 replayed, duplicated and reordered deliveries gave **0 double-applied and 0 backwards**, and 50 of 50 records ended in the right final state.
- **Q-3 · Fallback timing:** 200 calls to a stalled provider with a 200 ms deadline reached the fallback at p50 202.8 ms, **p99 203.1 ms** and max 203.1 ms. Plan is ≤ 220 ms.
- **Q-4 · Single-flight:** 100 simultaneous identical refreshes made **1 upstream call**, both when the provider stalled and when it was healthy.
- **Harness:** read-only **0**, break-control **2** (`runs/`).
- **Tests:** backend suite 271 passed; mobile `tsc` 0, eslint 0 errors, node tests 29/29.
- **Release:**
  - **Candidate:** `T7-C3` at the test-fix commit, stamped in `backend/RELEASE_COMMIT`.
  - **Compatibility:** T7-C1 against T6-C3 **pass**, T7-C3 against T7-C1 **pass**, with the empty status list marked unverified.
  - **Preview close-out:** **Released**.

## Boundary
- **Inside REQ-15:**
  - `backend/modules/integrations/`
  - new keys only in `platform_flags/registry.py`
  - `backend/tests/`
  - one include line in `server.py`
  - `mobile/src/features/aitools-link/`
  - the Profile insertion in `mobile/app/profile.tsx`
  - `docs/`
- **Root-ordered additions:** `backend/modules/platform_release/` (P0) and `backend/RELEASE_COMMIT` (the stamp).
- **Profile change:** one import line plus one row insertion.
- **Untouched:** nothing in `frontend/`, and no deploy actions.

## Fake providers only
- **Provider:** `test.webhook`. Its secrets are generated inside each test with `secrets.token_hex(32)`.
- **No external calls:** no real vendor calls and no keys. The AItools URL in tests is a synthetic `.invalid` one.

## Testing agent [observed]
- **Iteration 11:** every backend, release and mobile check passed, including JRN-1…9 on the API and at 390 px on web. It found one web difference and three minor issues, all fixed in `7227789`:
  - **Web new tab:** on web, Tools now opens a new tab with `noopener,noreferrer`, and the app stays open. Rechecked in the preview: a new tab opened at the registry URL.
  - **google.signin field:** the trailing comma is fixed in `data_received`. The registry now refuses list fields that aren't tuples.
  - **ops status:** `ops enable|disable` prints the effective status.
  - **URL rewriting:** the app passes the registry URL through without rewriting it.
- **Final candidate:** `T7-C3`. Compatibility against T7-C2 is **pass**, preview close-out is **Released**, and the harness gives 0/2.
