// VD-723.11: the last refusals in memory: short, exact, and never more than so many.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";

const file = new URL("../dist/src/drama/safety/refusals.js", import.meta.url);
test("a refusal holds for its time and at most ten seconds; the oldest go when it is full", async () => {
  assert.equal(existsSync(file), true, "the memory exists");
  /** @type {typeof import("../dist/src/drama/safety/refusals.js")} */
  const { Refusals } = await import(file.href);
  const last = new Refusals(3);
  last.note("a", 5, 0);
  last.note("b", 86_400, 0);
  assert.deepEqual([last.wait("a", 4001), last.wait("a", 5000), last.wait("b", 0)], [1, 0, 10]);
  assert.deepEqual([last.wait("b", 10_000), last.wait("c", 0)], [0, 0]);
  for (const k of ["b", "c", "d", "e"]) last.note(k, 5, 0);
  assert.deepEqual([last.wait("b", 0), last.wait("e", 0)], [0, 5]);
});
