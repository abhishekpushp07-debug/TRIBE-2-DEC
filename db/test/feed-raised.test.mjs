// VD-423.03 (plan 07, ruling 3): fifty dramas are rated UA16 while 5,000 reads a second go through the edge. No list, search or
// suggestion shows one of them after a minute, not even out of a phone's own store, and a phone that still has the card open
// gets no further file of it.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { Front } from "./feed-front.ts";
import { MINUTE } from "./feed-world.ts";
import { steady } from "../../benchmarks/drama/search-rate.ts";
import { PageEdge } from "../../scripts/drama/page-double.ts";

/** Longer than a copy can live in the process, the edge and the phone together (edge.ts). */
const LOAD = { rate: 5000, seconds: 58, open: Infinity };
const front = await Front.open("feed_raised");
after(() => front.close());
const phone = new PageEdge((path) => front.pages.get(path), "max-age");
const dramas = await front.plant(100);
const raised = dramas.slice(0, 50);
const lists = ["feed", "fresh"].flatMap((list) =>
  [1, 2, 3, 4, 5].map((n) => `feed?language=hi&list=${list}&version=1&page=${n}`),
);
const PAGES = [
  ...lists,
  "home?language=hi",
  "feed?language=hi&list=trending",
  "search?q=andhera",
  "search?q=andhera&sort=newest",
  "suggest?language=hi&q=and",
  `dramas/${dramas[90] ?? ""}/related`,
];

/** @type {WeakMap<Buffer, boolean>} */
const known = new WeakMap();
/** Whether a raised card is in it. The search's mark for its next page names a drama, which is no card. @param {Buffer} body */
function shows(body) {
  const seen = known.get(body);
  if (seen !== undefined) return seen;
  const text = body.toString().replace(/"next":"[^"]*"/u, "");
  const is = raised.some((id) => text.includes(id));
  known.set(body, is);
  return is;
}
/** Asks for the files of these cards until none is given any more; answers after how many ms. @param {readonly import("./feed-app.ts").Card[]} cards */
async function lastFile(cards) {
  const start = performance.now();
  let left = cards;
  while (left.length > 0) {
    assert.ok(performance.now() - start < MINUTE, `${left.length} still play`);
    await new Promise((done) => setTimeout(done, 500));
    const answers = await Promise.all(left.map((card) => front.plays(card)));
    left = left.filter((_, i) => answers[i]?.includes(200) === true);
  }
  return performance.now() - start;
}

test("VD-423.03 50 dramas are raised to UA16 during 5,000 reads a second: the last sight and the last file come within a minute", async (t) => {
  const cards = (await Promise.all(lists.slice(0, 5).map((path) => front.cards(path)))).flat();
  const open = cards.filter(({ id }) => raised.includes(id));
  assert.equal(open.length, 50);
  for (const card of open) assert.deepEqual(await front.plays(card), [200, 200]);
  const [start, last] = [performance.now(), { edge: 0, phone: 0 }];
  const reading = steady(LOAD, async (n) => {
    const store = n % 10 === 0 ? phone : front.pages;
    const { status, body } = await store.get(PAGES[Math.floor(Math.random() * PAGES.length)] ?? "");
    if (shows(body)) last[store === phone ? "phone" : "edge"] = performance.now() - start;
    return status === 200;
  });
  await new Promise((done) => setTimeout(done, 2000));
  const raise = performance.now() - start;
  assert.ok(Math.min(last.edge, last.phone) > raise - 500, "they are on show");
  await front.app.s.asWorker("update app.dramas set rating = 'UA16' where id = any ($1)", [raised]);
  const files = Math.round(await lastFile(open));
  const { calls, failed } = await reading;
  assert.ok(
    calls >= 0.99 * LOAD.rate * LOAD.seconds && failed === 0,
    `${calls} reads, ${failed} failed`,
  );
  const [edge, own] = [Math.round(last.edge - raise), Math.round(last.phone - raise)];
  t.diagnostic(
    `${calls} reads; last card: edge ${edge} ms, phone ${own} ms; last file ${files} ms`,
  );
  // The reads went on after this, so what was seen last is the last there is.
  assert.ok(Math.max(edge, own, files) < (LOAD.seconds - 4) * 1000);
});
