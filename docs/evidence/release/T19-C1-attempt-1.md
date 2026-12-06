# T19-C1 cut: attempt 1 refused by the perf gate (not cut, not deployed)

Labels: **measured** (run and seen), **inferred** (from code or results).

## Done before the gate (measured)
- **P3a-R3 `cb6bc2b`:** a revoke releases every claim the account holds. Full suite: `967 passed, 6 skipped`.
- **Housekeeping `01b347c`:**
  - product-doc edits under `/app/memory/product`: golden rules, decision register, STATUS, the D-75 lean context;
  - the tester's T19 e1 live checks from iteration 57, with `preview_quiet` added to the 3 claim-queue modules;
  - test reports 20–24;
  - `.emergent`.
- **Contract:**
  - `contract check`: `[]`. Its N-1 is `T18-C1` (`last_released()`).
  - Served contract against the released T18-C1: 0 breaking changes, 0 removed operations, 9 added:
    - `POST /api/v1/reports`
    - `GET /api/v1/reports/mine`
    - `GET /api/v1/safety/staff/me`
    - `GET /api/v1/safety/queues`
    - `POST /api/v1/safety/claims`
    - `POST /api/v1/safety/claims/{case_id}/renew`
    - `DELETE /api/v1/safety/claims/{case_id}`
    - `GET /api/v1/safety/cases/{case_id}`
    - `POST /api/v1/safety/cases/{case_id}/actions`
- **Events gate:** `True []`. **Policy gate:** `[]`.
- **Read-only harness:** exit 0, hygiene clean (570 files).
- **Tracked tree:** clean.

## The perf gate (measured)
- **Command:** `python -m modules.platform_release.candidate --id T19-C1 --evidence <the T18-C1 list> docs/evidence/tribe/phase-019/`.
- **Load:** 0.86 (1-minute, 16 CPUs, so 0.05 per CPU) just before the run. The gate itself requires ≤ 0.25 per CPU
  before each pass, and it did start pass 1.
- **Result:** `refused: perf: pass 1 of 3 is not green (1 failed, 3 passed, 10 warnings in 117.89s)`.
- **Which test failed is not known:** the gate keeps only the summary line, and no junit file was written.
- **Not retried** (D-70, no retry-until-green). No manifest, `RELEASE_COMMIT` stamp or released contract was written.
  `/api/v1/release` still shows `T18-C1`.
- **After the gate:** preview workers back to unpaused (the gate restores them), scopes `{}`.

## Q-10 (D-73), once against the live server, outside the gate (measured)
- **Meter:** the T11 priority lane, `POST /api/v1/auth/session` with a fresh sink ticket each time. 40 sequential
  requests unflooded, then 40 while 32 report streams (twice the safety class cap of 16, one actor each, pooled
  connections) flood `POST /api/v1/reports`.
- **Unflooded:** p95 **48.0 ms** (median 46.1).
- **Flooded:** p95 **107.2 ms** (median 47.1); all 40 priority requests got 200.
- **Flood:** 724 requests: 299 × 201, 362 × 503 (shed by the safety class at its cap), 63 × 429.
- **Plan (within 10% of unflooded): not met.** The ratio is 2.23.
- **Must (T11 priority, under 500 ms): met.**
- **First try produced no number:** the client ran out of the pod's 1024 ephemeral ports (`32768–33791`). It made
  8 actors and a new connection per request, so most requests were 429s and the connections closed. The second try
  used 32 actors and a pooled client, and is the measurement above.
- **Cleanup:** 73 accounts, 32 reports, 1 case, 32 versions and 1 profile removed.

## Preview after (measured)
- No worker paused, scopes `{}`, open DLQ 0.
- Breaker closed, not forced.
- `staff list` is `[]`, and the safety collections are 0.

## Needs a ruling
1. **The perf gate:** a diagnostic run of the 4 perf tests, outside the gate, to name the failure? Then a second
   candidate `T19-C1` (attempt 2), with the cause recorded, or a renamed id?
2. **Q-10 Plan miss:** p95 rises 2.2× under a safety flood, while still under the Must. Accept it for T19, or open a
   T20 item? A likely cause (inferred, not measured): the single-process server shares one event loop between the
   lanes.
