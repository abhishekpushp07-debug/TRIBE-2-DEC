// VD-413.09 (plan 07): how long a release and a takedown take to reach the viewers' searches, in real time, through an edge
// that hears of nothing and only keeps its copies as long as they say.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { EdgeDouble } from "./edge-pages.ts";
import { times } from "./feed-world.ts";
import { openSearch } from "./search-app.ts";
import { word } from "./search-titles.ts";
import { release } from "./search-world.ts";

const app = await openSearch("search_edge");
after(() => app.close());
const MANY = 200;
const texts = (/** @type {number} */ from) =>
  times(MANY, (n) => word(from + n).roman + word(from + 700 + n).roman);
const [coming, going] = [texts(500), texts(5500)];
/** @type {string[]} */
let held;
before(async () => {
  held = await release(
    app.s,
    going.map((title) => ({ title })),
  );
});

const edge = new EdgeDouble(app.url);
const all = [...coming, ...going];
const path = (/** @type {string} */ q) =>
  `/api/v1/public/search?${new URLSearchParams({ q, exact: "1" }).toString()}`;
/** How many dramas a viewer sees for each text now; twenty viewers ask at a time. */
async function seen() {
  const found = [];
  for (let n = 0; n < all.length; n += 20) {
    const answers = await Promise.all(all.slice(n, n + 20).map((q) => edge.get(path(q))));
    found.push(...answers.map((text) => JSON.parse(text).dramas.length));
  }
  return found;
}
/** Looks each second until every text is answered as in `wanted`; the time each took from `start` on. */
/** @param {number[]} wanted @param {number} start */
async function watched(wanted, start) {
  const took = all.map(() => 0);
  while (took.includes(0)) {
    const now = await seen();
    const ms = performance.now() - start;
    const late = took.filter((one) => one === 0).length;
    assert.ok(ms < 60_000, `${late} of 400 not within 60 s`);
    for (const [n, dramas] of now.entries())
      if (took[n] === 0 && dramas === wanted[n]) took[n] = ms;
    await sleep(1000);
  }
  return took;
}

test("VD-413.09 through the edge's copies 200 releases are found and 200 takedowns are gone within 60 s", async (t) => {
  assert.equal(new Set(all).size, 2 * MANY);
  const [before, wanted] = [0, 1].map((first) => all.map((_, n) => (n < MANY ? first : 1 - first)));
  // Viewers ask for every one of them each second, so the edge has a copy of each from before the change.
  for (let second = 0; second < 6; second += 1) {
    assert.deepEqual(await seen(), before);
    await sleep(1000);
  }
  const [asked, start] = [edge.asked, performance.now()];
  await Promise.all([
    release(
      app.s,
      coming.map((title) => ({ title })),
    ),
    app.s.asWorker("update app.dramas set held = true where id = any ($1)", [held]),
  ]);
  const took = await watched(wanted ?? [], start);
  const slowest = (/** @type {number[]} */ one) => (Math.max(...one) / 1000).toFixed(1);
  t.diagnostic(
    `found after ${slowest(took.slice(0, MANY))} s at most, gone after ${slowest(took.slice(MANY))} s, with ${edge.asked - asked} questions to the server`,
  );
  await sleep(2000);
  assert.deepEqual(await seen(), wanted, "and it stays so");
});
