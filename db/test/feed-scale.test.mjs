// VD-401.12 (plan 07): what the lists of a large catalogue cost. 2,000 dramas by default; SCALE_DRAMAS=100000 is the measured
// size.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, before, test } from "node:test";
import { Stage, only } from "./drama.ts";
import { fillCatalogue, p95, scans } from "./feed-scale.ts";
import { PAGE } from "../../apps/api/dist/src/drama/feed/feed.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";
import { FRESH, SCORED } from "../../apps/worker/dist/src/feed/sources.js";

const DRAMAS = Number(process.env.SCALE_DRAMAS ?? 2000);
/** @type {Stage} */
let s;
before(async () => {
  s = await Stage.open("feed_scale");
  await fillCatalogue(s, DRAMAS);
});
after(() => s.close());

/** @param {number} minute */
const build = (minute) =>
  buildFeed({ pool: s.worker, worker: "w-1" }, new Date(Date.now() + minute * 60_000));
/** Times one cold page of a list, as the API reads it. @param {number} i */
async function read(i) {
  const start = performance.now();
  const page = 1 + (i % 25);
  await s.api.query(PAGE, ["feed", i % 2 === 0 ? "ta" : "hi", "", 1, page * 20 - 19, page * 20]);
  return performance.now() - start;
}

test("VD-401.12 every list is built without reading a table of episodes or files from end to end", async (t) => {
  const start = performance.now();
  const written = await build(0);
  const took = performance.now() - start;
  t.diagnostic(
    `${written} lists of ${DRAMAS} dramas in ${Math.round(took)} ms, load ${loadavg().join(" ")}`,
  );
  assert.equal(written, 14 * 34);
  assert.ok(took < 60_000);
  for (const sql of [FRESH, SCORED]) {
    const cursor = `declare c cursor for ${sql.replaceAll("$1", "'hi'")}`;
    /** @type {{ "QUERY PLAN": [{ Plan: import("./feed-scale.ts").Node }] }[]} */
    const found = (await s.admin.query(`explain (format json) ${cursor}`)).rows;
    const whole = scans(only(found)["QUERY PLAN"][0].Plan);
    assert.deepEqual(
      whole.filter((table) => table !== "channels"),
      [],
    );
  }
});

test("VD-401.12 readers while the lists are built, measured", async (t) => {
  const quiet = [];
  for (let i = 0; i < 300; i += 1) quiet.push(await read(i));
  const state = { building: true };
  const work = (async () => {
    for (let minute = 1; minute <= 5; minute += 1) await build(minute);
    state.building = false;
  })();
  const busy = [];
  for (let i = 0; state.building; i += 1) busy.push(await read(i));
  await work;
  t.diagnostic(
    `cold page p95 ${p95(quiet).toFixed(1)} ms alone, ${p95(busy).toFixed(1)} ms beside the builder (${busy.length} reads), ${DRAMAS} dramas, load ${loadavg().join(" ")}`,
  );
  assert.ok(p95(busy) < 100);
});
