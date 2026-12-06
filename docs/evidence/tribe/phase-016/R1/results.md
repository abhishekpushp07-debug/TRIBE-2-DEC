# T16-R1: deterministic breaker recovery tests (test-only)

## Cause
`tests/test_t16_p5_breaker.py::test_recovery_readmits_gradually_and_keeps_the_provider_rate_within_budget` failed
once under the 2-worker full run (iterations 46–48). The rate budget passed, but the final check saw `half_open`.
The breaker runs on an accelerated clock (K = 20 breaker seconds per real second), and recovery advanced only as
fast as the 40 simulated clients got CPU. When the CPU was shared, the 3-second real window ran out before
`HALF_OPEN_CLOSE_AFTER` admitted successes and the 30 s ramp were done.

## Change (`tests/test_t16_p5_breaker.py` only)
- The `br` fixture clock gains a test-controlled `SKEW` (breaker seconds added on top of the scaled clock).
- New `drive_to_closed`: each step adds 0.5 breaker seconds and makes one gated grant plus read, so the fake store
  records a real success. It stops when `closed` and `ramp_from is None`. It is bounded by steps (400), not wall time.
- Recovery test: the rate windows and budget are unchanged, and only calls inside the measured window count. Two
  new checks: when the window ends the breaker must already have left `open` (`half_open` or `closed`), and after
  driving, recovery must be complete (`closed`, ramp over). This adds a check; nothing is relaxed.
- Same pattern in `test_jrn61_errors_open_the_breaker_fail_fast_then_recover_gradually`: its recovery loop was
  bounded by 10 s of wall time. Each step now also adds 0.25 breaker seconds, bounded by 800 steps.
- Q-8 (`test_q8_storage_faults_never_slow_sign_in_or_text`, a +20 ms p95 latency Must) is now `load_isolated`, per
  T15-R2. It uses the real clock. Under artificial load it failed with p95 +47 ms, so a neighbour's load must not be
  measured.
- Also checked: `e1_tests/test_tscheck_t16_jrn61_breaker.py` (accelerated clock). It never waits for recovery, so
  it does not have this pattern. No other test patches `breaker.clock`.

## Proof
- With 12 CPU-burning processes running, `-k "recovery or jrn61"` passed 3 runs out of 3 (about 12 s each). The
  recovery peak was 12/s against a budget of 41/s.
- Full suite, the supported way, twice in a row:
  - run 1: `816 passed, 6 skipped, 114 warnings in 790.07s (0:13:10)`, exit 0;
  - run 2: `816 passed, 6 skipped, 114 warnings in 793.95s (0:13:13)`, exit 0.
  (816 includes the tester's t16 e1 files, which are still untracked and go in the C1 housekeeping commit.)
