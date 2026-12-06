# T19-C1 — D-82 Q-3 A/B/C diagnosis (not a retry; no candidate cut)

Labels: **measured**, **inferred**, **guessed**. Raw per-run data: `T19-C1-q3-ab.json`.

## Conditions — measured
- Gate calm rule before every run (load ≤ 0.25 per CPU; values below), preview workers paused through the audited
  pause (`E1-perf-diag`, all 8 kinds incl. safety_triage/safety_actions), restored in `finally`.
- Both Q-3 tests, 3 pytest runs each per arm, interleaved A, B, C. `-n 0`, `-m perf`.
- Arm A: in the spawned worker only, `safety.triage` evaluates off and the `safety_triage` subscription is removed
  (so the triage consumer loop and the actions reconciler never run). Arm B: T19 as shipped. Arm C: the same tests
  from a `git worktree` at T18-C1 `b7009f8` (test databases only; worktree removed afterwards).
- Switch and instrumentation were injected by a pytest plugin outside the repo into the spawned worker; no product,
  test or preview flag change. Instrumentation: a pymongo connection-pool listener with the loop kind per task.
  It adds latency to every arm alike (about +0.7 s on p95 against the uninstrumented set) — measured/inferred.

## Per-run p95 lag (instrumented set) — measured
| test | arm | run | load before | p95 s | per-surge p95 s | relay peak | consumer peak | total peak | triage/actions checkouts | worker warnings |
|---|---|---|---|---|---|---|---|---|---|---|
| t14 | A | 1 | 0.053 | 5.83 | [5.95, 5.63, 5.78] | 15 | 32 | 32 | 0 | 0 |
| t14 | B | 1 | 0.107 | 5.61 | [5.84, 5.23, 5.53] | 17 | 30 | 30 | 0 | 0 |
| t14 | C | 1 | 0.167 | 6.42 | [5.6, 6.76, 5.87] | 16 | 31 | 30 | 0 | 0 |
| t15 | A | 1 | 0.204 | 5.577 | - | 16 | 29 | 29 | 0 | 0 |
| t15 | B | 1 | 0.187 | 5.643 | - | 13 | 28 | 29 | 0 | 8 |
| t15 | C | 1 | 0.198 | 5.464 | - | 13 | 30 | 29 | 0 | 0 |
| t14 | A | 2 | 0.18 | 5.84 | [5.71, 5.65, 6.06] | 16 | 30 | 29 | 0 | 0 |
| t14 | B | 2 | 0.242 | 6.02 | [6.23, 5.69, 5.93] | 14 | 33 | 30 | 0 | 0 |
| t14 | C | 2 | 0.25 | 5.67 | [5.78, 5.62, 5.61] | 14 | 31 | 29 | 0 | 0 |
| t15 | A | 2 | 0.241 | 5.573 | - | 15 | 28 | 29 | 0 | 0 |
| t15 | B | 2 | 0.184 | 5.535 | - | 13 | 28 | 29 | 0 | 8 |
| t15 | C | 2 | 0.16 | 5.418 | - | 16 | 29 | 30 | 0 | 0 |
| t14 | A | 3 | 0.166 | 5.88 | [5.81, 5.9, 5.96] | 14 | 32 | 29 | 0 | 0 |
| t14 | B | 3 | 0.166 | 6.17 | [6.01, 5.99, 6.36] | 17 | 33 | 29 | 0 | 0 |
| t14 | C | 3 | 0.242 | 6.09 | [6.47, 5.64, 5.6] | 14 | 30 | 29 | 0 | 0 |
| t15 | A | 3 | 0.24 | 5.495 | - | 14 | 29 | 28 | 0 | 0 |
| t15 | B | 3 | 0.16 | 5.869 | - | 12 | 35 | 30 | 0 | 8 |
| t15 | C | 3 | 0.129 | 6.057 | - | 15 | 29 | 31 | 0 | 0 |

Per arm (instrumented):
- t14 arm A: [5.83, 5.84, 5.88] (mean 5.85)
- t14 arm B: [5.61, 6.02, 6.17] (mean 5.93)
- t14 arm C: [6.42, 5.67, 6.09] (mean 6.06)
- t15 arm A: [5.577, 5.573, 5.495] (mean 5.55)
- t15 arm B: [5.643, 5.535, 5.869] (mean 5.68)
- t15 arm C: [5.464, 5.418, 6.057] (mean 5.65)

Uninstrumented set:
- t14 T19 as shipped: [5.15, 4.84, 4.73, 5.12, 5.28, 5.89]
- t14 T18-C1: [5.07, 5.98, 5.17]
- t15 T19 as shipped: [5.225, 4.858, 5.044, 5.095, 5.973, 4.923]
- t15 T18-C1: [4.607, 4.854, 5.349]

The first set ran without the instrumentation because the plugin missed the module names, so its "A" runs were
as shipped (B). It is kept as an uninstrumented T19-vs-T18 comparison only — measured.

## Allocation and usage — measured
- `pool_plan()` = (40, 12, 24): pool 40, relay 12, consume 24, 4 spare (D-50), identical in all arms.
- Peak checked-out connections for the whole worker: 28–32 of 40; the longest checkout wait in any run 31 ms.
  The pool never ran out.
- Per kind: relay peak 12–17, consumer peak 28–35 (each includes its own flag, lease and pause reads, so above
  the slot share), projection 4, erasure ≤ 3.
- `safety_triage` and the actions reconciler: **0 connection checkouts in every run of every arm**. They took no
  share from the relay or `security_notice`.

## Result
- The arms do not differ. T18-C1 code fails the same 5 s Must on today's machine (instrumented means: t14 C 6.06 s
  vs B 5.93 s vs A 5.85 s; t15 C 5.65 s vs B 5.68 s vs A 5.55 s; uninstrumented T18-C1 t14 5.07/5.98/5.17 s) —
  measured. No T19 regression is shown; no cause is claimed.
- That the margin moved with the machine since the T18-C1 cut — inferred, not measured.

## A finding that is not the cause — measured
In arm B the projection test's worker logged `events relay paused: TypeError` 8 times per surge. The test stubs
`worker.projection_on` with a no-argument `on()`; T19's relay step calls `projection_on(TRIAGE_KEY)`, so every
flag read (5 s) raises and the relay loop takes its 2 s error pause. Arm B is not slower than A or C here, and
production calls the real function. Left unchanged pending a ruling (a test-fidelity fix, not a loosening).
