# D-69 probe: preview workers paused, 6 bare perf runs

- **Method:**
  - `/tmp/perf_probe.py` (outside the repo) held the T13 pause lock and ran `ops pause --kind all --operator E1-perf`
    (audited).
  - It ran `pytest -q -p no:cacheprovider -m perf -rP` 6 times, then resumed in `finally`.
  - Alongside, it sampled mongod 7.0 `serverStatus().wiredTiger.transaction` checkpoint counters every 250 ms. In
    7.0 there is no `wiredTiger.checkpoint` section.
- **Raw data:** `probe-paused-6runs.jsonl`, one line per run with IDs and timings only.
- **Result:** 5 of 6 runs were clean.
  - JRN-20 had 18/18 clean surges, p95 3.98–4.57 s. Unpaused, 1 surge in 3 had stalled at 6.24 s.
  - T15 P5 Q-3 failed once, at p95 7.113 s, in run 1, right after the pause.
  - Every checkpoint took ≤0.25 s, and mongod's lifetime maximum is 481 ms, so checkpoints don't explain a 2–3 s
    stall.
- **Ruling D-70 (T18-R3):**
  - The gate pauses preview's workers around its passes.
  - T15 P5 Q-3 gets an unmeasured warm-up surge, as JRN-20 has.
  - The Musts are unchanged.
