// VD-424.03, VD-425.03 (plan 07): the double of the page edge keeps answers by the rules of their cache-control, no longer and
// no shorter, so that what stands behind it is measured and not the double.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";

/** @type {typeof import("../../drama/page-double.ts")} */
let double;
before(async () => {
  const file = join(import.meta.dirname, "../../drama/page-double.ts");
  assert.equal(existsSync(file), true, "the double exists");
  double = await import("../../drama/page-double.ts");
});
const RULE = "public, max-age=10, s-maxage=30, stale-while-revalidate=10, stale-if-error=86400";
/** An origin whose answers count up, and an edge before it on a clock that the test moves.
 * @param {import("node:test").TestContext} t @param {"s-maxage" | "max-age"} life */
function site(t, life = "s-maxage") {
  t.mock.timers.enable({ apis: ["Date"], now: 1_000_000 });
  const origin = { status: 200, rule: RULE, count: 0 };
  const edge = new double.PageEdge(() => {
    origin.count += 1;
    if (origin.status === 0) return Promise.reject(new Error("nobody answers"));
    const headers = new Headers({ "cache-control": origin.rule });
    const body = Buffer.from(String(origin.count));
    return Promise.resolve({ status: origin.status, headers, body });
  }, life);
  const read = async (path = "/a") => {
    const { status, body } = await edge.get(path);
    return `${status} ${body.toString()}`;
  };
  /** @param {number} seconds */
  const at = (seconds) => {
    t.mock.timers.setTime(1_000_000 + seconds * 1000);
  };
  return { origin, edge, read, at };
}

test("VD-425.03 one answer serves all readers for its 30 s, one more while it is asked again, and both sides are counted", async (t) => {
  const { edge, read, at } = site(t);
  const all = await Promise.all(Array.from({ length: 100 }, () => read()));
  assert.deepEqual(new Set(all), new Set(["200 1"]), "a hundred misses at once are one call");
  at(29);
  assert.equal(await read(), "200 1");
  at(31);
  assert.deepEqual([await read(), await read()], ["200 1", "200 2"], "old once, then the new one");
  at(31 + 41);
  assert.equal(await read(), "200 3", "past both times the reader waits for a new one");
  assert.equal(await read("/b"), "200 4", "every address is an answer of its own");
  assert.deepEqual(edge.stats, { asked: 105, origin: 4 });
});

test("VD-424.03 while the origin fails or is gone the last good answer goes on for its day, and not longer", async (t) => {
  const { origin, read, at } = site(t);
  await read();
  for (const status of [503, 0]) {
    origin.status = status;
    at(23 * 3600);
    assert.equal(await read(), "200 1");
    assert.match(await read("/new"), status === 0 ? /^504 $/u : /^503 /u, "there is nothing old");
  }
  at(86_400 + 31);
  assert.match(await read(), /^504 /u);
  origin.status = 200;
  assert.match(await read("/new"), /^200 /u, "a failure was never kept");
});

test("VD-424.09 no-store is never kept, a refusal only for its own time, and a phone keeps its ten seconds", async (t) => {
  const { origin, read, at } = site(t, "max-age");
  assert.deepEqual([await read(), await read()], ["200 1", "200 1"]);
  at(21);
  assert.equal(await read(), "200 2");
  origin.rule = "no-store";
  assert.deepEqual([await read("/b"), await read("/b")], ["200 3", "200 4"]);
  Object.assign(origin, { status: 404, rule: "public, max-age=5, s-maxage=10" });
  assert.deepEqual([await read("/c"), await read("/c")], ["404 5", "404 5"]);
  at(27);
  assert.equal(await read("/c"), "404 6");
});
