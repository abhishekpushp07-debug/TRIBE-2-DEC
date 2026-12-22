// VD-401.04 (plan 07): a crowd on one page of the feed costs the database one statement per refill of each process.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { caller, openApi } from "./drama-api.ts";
import { times } from "./feed-world.ts";
import { wire } from "./wire.ts";
import { calm, startApi } from "../../apps/api/dist/test/harness.js";

const PAGE = "GET /api/v1/public/feed?language=hi";
const LIMIT_S = 5; // of a machine that has nothing else to do
const FRESH_S = 2; // a process asks again after at least this long
/** @type {import("./wire.ts").Wire} */
let line;
const { call, close } = await openApi("feed_crowd", async (env) => {
  line = await wire(env.DATABASE_URL ?? "", "_lists");
  return startApi({ ...env, DATABASE_URL: line.url });
});
after(async () => {
  await close();
  line.close();
});

test("VD-401.04 10,000 readers of one page over two processes", async (t) => {
  const second = await startApi({ DATABASE_URL: line.url, RATE_LIMIT_IP_PER_MIN: "1000000" });
  t.after(() => second.stop());
  const both = [call, caller(second.url)];
  // Both have their connection open, and then no copy that is still fresh.
  for (const read of both) assert.equal((await read(PAGE)).status, 200);
  await new Promise((done) => setTimeout(done, 11_000));
  const before = line.sent();
  const start = performance.now();
  const failed = [];
  for (let done = 0; done < 10_000; done += 200) {
    const read = times(100, () => both.map((ask) => ask(PAGE))).flat();
    for (const answer of await Promise.all(read))
      if (answer.status !== 200) failed.push(answer.status);
  }
  const took = (performance.now() - start) / 1000;
  const reads = line.sent() - before;
  t.diagnostic(
    `10,000 reads in ${took.toFixed(1)} s, ${reads} statements, load ${loadavg().join(" ")}`,
  );
  if (calm(t)) assert.ok(took < LIMIT_S, `${took} s`);
  assert.deepEqual(failed, []);
  assert.ok(reads >= 1 && reads <= 2 * (Math.ceil(took / FRESH_S) + 1), `${reads} statements`);
});
