# Tribe 6 P4 · Flag-cohort canary with automatic halt (CS-202, REQ-11..13) [observed 2026-12-03 UTC]

- **Open (REQ-11):** `python -m modules.platform_release.canary open --key K --campus …|--app-version …|--account … --operator --reason [--hours]`.
  - It turns K on only for the cohort, through the Tribe 5 flag tool, with an audit entry and an expiry.
  - It stores the start time, the cohort and the halt rules in `release_canaries`.
  - It refuses the safety class, unknown keys, a second open canary for the same key, and invalid cohort values. Values are validated before any write.
- **Measure:** `observe.CanaryRoute` measures guarded routes per cohort while a canary is open for their key: status, latency, and 2xx outside the cohort (a denial violation).
  - Measurements are buffered and flushed every 2 s to `release_observations`.
  - Nothing is written while no canary is open.
- **Check (REQ-12):** an in-process job starts from the release router's startup handler and runs `check_once` every 60 s, on the minute (D-26).
  - **Lease:** it takes the `canary_checker` lease, whose fence goes up on every grant.
  - **Rules:** canary against the rest over the last 60 s:
    - 5xx rate above 0.05 and above control + 0.02;
    - p95 above 1000 ms and above 2× control;
    - any denial violation.
  - **Halt:** a compare-and-set from open to halting on the fence, then the cohort rules are written off (operator `canary-halt`, with the reason), then the state becomes halted. A halting canary is completed on the next check.
  - **Idle:** an idle check writes nothing; the unit test confirms 0 collections are created.
- **Unit tests:** `modules/platform_release/tests/test_canary.py`, 10 tests:
  - the open command and its refusals;
  - the idle check writes nothing;
  - each halt rule (5xx, p95, violation) gives off plus an audit entry;
  - healthy traffic, small samples and failures in the rest only do not halt;
  - a held lease skips the check, and a stale fence loses the compare-and-set;
  - a halting canary is resumed;
  - an in-process end-to-end fault turns A off while B was never on;
  - the job is registered on `server.app`.

## Q-2 · Three timed rehearsals on preview (public URL), `p4-canary-timing.json`
| Run | Fault → cohort off | Reason | Audit | B ever 200 |
|---|---|---|---|---|
| 1 | 25.3 s | 5xx rate | yes | no (only 404) |
| 2 | 52.0 s | 5xx rate | yes | no |
| 3 | 51.0 s | 5xx rate | yes | no |

**Worst: 52.0 s.** Plan 60 s is met; Must is 120 s. The time depends on where the fault lands within the minute.
