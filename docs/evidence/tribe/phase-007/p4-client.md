# Tribe 7 P4 · One outbound client wrapper (CS-233, REQ-9/REQ-10, JRN-6, Q-3/Q-4) [observed 2026-12-03 UTC]

`modules/integrations/client.py` is the single wrapper every provider call goes through. Fake providers only.

- **Kill switch:** a provider that isn't usable gets no upstream call; the caller gets the fallback (`disabled`).
  - Usability is cached for 1 s and refreshed by one caller at a time, so a burst makes one flag read.
- **Deadline:** counted from the start of `call()`, so the gate checks count against it.
- **Aggregate budget:** `client.budget(ms)` caps every call in a request.
  - **Test:** three sequential calls under a 300 ms budget, each with a 200 ms deadline, came back as timeout, timeout, then `budget` (no call made), in ≤ 350 ms total.
- **Retries:** only `retry_on` classes are retried (default `RetryableError`), with full-jitter exponential backoff capped by the time left.
  - A non-retryable error makes exactly 1 call.
  - Timeouts are not retried.
- **Circuit breaker:** opens after 5 consecutive failures; while open, calls get `circuit_open` with no upstream call. After the 30 s cool-down, one half-open probe is let through, and a success closes it.
- **Single-flight:** callers with the same (provider, op, key) share one upstream call; each still waits at most its own deadline.
- **Fully async:** a non-coroutine `fn` is refused with `TypeError`.

## Numbers
- **JRN-6 / Q-4** (`q4-single-flight.json`):
  - **Stalled provider:** 100 identical refreshes made **1 upstream call**. All 100 got the fallback; the slowest took 200.8 ms. One timeout was recorded.
  - **Healthy provider:** 100 identical refreshes made **1 upstream call**.
- **Q-3** (`q3-fallback.json`): 200 concurrent calls to a stalled provider with a 200 ms deadline.
  - p50 202.8 ms, **p99 203.1 ms**, max 203.1 ms.
  - Plan is deadline + 20 ms = 220 ms.
  - The first run, before the deadline included the gate checks and before the cache, had p99 422 ms; it is kept here as the fix's evidence.
