import assert from "node:assert/strict";
import { test } from "node:test";
import { TestClock, WindowLimiter } from "../dist/index.js";

test("VD-417.14 a limiter says how long a key still waits without counting the question", () => {
  const clock = new TestClock("2026-12-22T00:00:00Z");
  const limiter = new WindowLimiter(2, 60_000, 3, clock);
  const waits = () => ["a", "b"].map((key) => limiter.peek(key));
  assert.deepEqual(waits(), [0, 0]);
  assert.deepEqual([limiter.size, limiter.hit("a"), limiter.hit("a")], [0, 0, 0]);
  assert.deepEqual(waits(), [60, 0]);
  clock.advance(59_500);
  assert.deepEqual(waits(), [1, 0]);
  clock.advance(500);
  assert.deepEqual([...waits(), limiter.hit("a")], [0, 0, 0]);
});
