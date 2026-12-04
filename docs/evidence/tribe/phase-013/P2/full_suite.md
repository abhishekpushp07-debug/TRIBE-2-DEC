# Tribe 13 P2 · full backend suite

| Run | Result | Notes |
|---|---|---|
| 1 | 597 passed, 2 failed | `tests/test_t10_p1_schema.py` (the new `platform_events.` prefix, and an index build creating its own collection): fixed in the test |
| 2 | 597 passed, 2 failed | A sign-in code got the provider's throttle (503 `send_failed`, `error:RuntimeError` = 429), which is a sink-limit failure. It was **not patched**. The preview notice budget was lowered from 5 to 3. The other failure was `e1_tests/test_tscheck_t11_r2` slow bodies, 62 of 64 under load; it passes alone, as at T12 |
| 3 (after the hour's reset) | 599 passed, 4 skipped, 0 failed | before the testing-agent fixes |
| 4 | **599 passed, 4 skipped, 0 failed** | the final tree, after those fixes; harness exits 0, contract has 0 findings, the digest is unchanged |
