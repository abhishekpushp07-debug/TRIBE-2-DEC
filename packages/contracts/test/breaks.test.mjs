import assert from "node:assert/strict";
import { test } from "node:test";
import document from "../openapi.json" with { type: "json" };

/** @returns {Promise<(before: unknown, after: unknown) => string[]>} */
async function comparer() {
  const { breaks } = await import("../../../scripts/contracts/breaks.ts").catch(() => {
    assert.fail("nothing compares two contracts yet");
  });
  return breaks;
}

test("VD-124.04 a contract compared with itself breaks nothing", async () => {
  const breaks = await comparer();
  assert.deepEqual(breaks(document, structuredClone(document)), []);
});
