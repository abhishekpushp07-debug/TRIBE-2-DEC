// VD-705.10 on a small scale; the large run and its numbers: scripts/drama/alert-lag.ts, benchmarks/drama/alerts.csv.
import assert from "node:assert/strict";
import { test } from "node:test";
import { lag } from "../../../scripts/drama/alert-lag.ts";

test("one of two workers is killed with calls in its hand while a crowd uses the API: each call that is due goes out, none a minute late", async () => {
  const found = await lag(1_000, 20);
  assert.ok(found.due > 200, `${String(found.due)} due`);
  assert.equal(found.sent, found.due);
  assert.equal(found.wrong, 0, "none before its time");
  assert.ok(found.lost > 0, "the killed one had calls in its hand");
  assert.ok(found.worst_ms < 60_000, `the latest after ${String(found.worst_ms)} ms`);
});
