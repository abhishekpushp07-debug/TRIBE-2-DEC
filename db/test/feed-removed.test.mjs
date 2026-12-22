// VD-424.05, VD-424.08 (plan 07): a drama taken down while the ranking or the whole database is away leaves the lists and the
// video edge within a minute, and staff hear of the fault once.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { Front } from "./feed-front.ts";
import { Member } from "./feed-member.ts";
import { MINUTE } from "./feed-world.ts";
import { until } from "./search-lists.ts";
import { RULES } from "../../apps/api/dist/src/drama/edge.js";
import { blockNow } from "../../apps/worker/dist/src/safety/outside.js";

/** The longest a copy at the edge is served after the process behind it has a new answer. */
const EDGE_MS = (RULES.feed.edge + RULES.feed.refill) * 1000;

const front = await Front.open("feed_removed");
after(() => front.close());
const dramas = await front.plant(80);
const [first = "", ...others] = dramas.slice(40);
const PAGES = [
  "home?language=hi",
  ...[1, 2, 3, 4].map((n) => `feed?language=hi&version=1&page=${n}`),
  "feed?language=hi&list=trending",
  "search?q=andhera",
  "suggest?language=hi&q=and",
  `dramas/${dramas.at(-1) ?? ""}/related`,
];
/** Which of these stand on one of the pages, read at the edge or straight from the process behind it. The mark where a search
 * goes on names the last drama of its page, which is no card. @param {readonly string[]} some */
async function shown(some, read = (/** @type {string} */ path) => front.text(path)) {
  const texts = await Promise.all(PAGES.map(read));
  const cards = texts.join("").replaceAll(/"next":"[^"]*"/gu, "");
  return some.filter((id) => cards.includes(id));
}
const straight = async (/** @type {string} */ path) => (await front.origin(path)).body.toString();

/**
 * Takes twenty dramas down and answers when their files are refused and when the edge can show none any more: the process
 * behind it is waited for, and the longest life of a copy at the edge is added by the clock.
 * @param {import("node:test").TestContext} t @param {readonly string[]} some @param {() => Promise<unknown>} takeDown
 */
async function gone(t, some, takeDown) {
  front.pages.copies.clear(); // the clock of the test before went ahead
  const cards = (await Promise.all([1, 2, 3, 4].map((n) => front.cards(PAGES[n] ?? "")))).flat();
  const ours = cards.filter(({ id }) => some.includes(id));
  assert.equal(ours.length, 20);
  const plays = async () => (await Promise.all(ours.map((card) => front.plays(card)))).flat();
  assert.deepEqual(new Set(await plays()), new Set([200]));
  assert.deepEqual(await shown(some), some);
  await takeDown();
  const files = await until(20_000, async () => (await plays()).every((status) => status === 403));
  const made = await until(20_000, async () => (await shown(some, straight)).length === 0);
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + EDGE_MS });
  assert.deepEqual(await shown(some), []);
  const took = files + made + EDGE_MS;
  assert.ok(took < MINUTE, `${took} ms`);
  t.diagnostic(`files refused after ${files} ms, cards gone after ${took} ms at the latest`);
}

test("VD-424.05 with the ranking dead, 20 dramas are taken down: no card and no file of them after a minute", async (t) => {
  await front.app.s.seed("alter table app.choices rename to choices_away");
  try {
    const who = await Member.join(front.app);
    const { body } = await who.ask("GET /api/v1/me/feed?language=hi");
    assert.equal(body.fallback, true);
    const some = dramas.slice(0, 20);
    await gone(t, some, () =>
      front.app.s.asWorker("update app.dramas set state = 'removed' where id = any ($1)", [some]),
    );
  } finally {
    await front.app.s.seed("alter table app.choices_away rename to choices");
  }
});

test("VD-424.08 a dead ranking is one alarm with the share of plain feeds, and one all clear", async (t) => {
  const who = await Member.join(front.app);
  /** @param {string} word */
  const lines = (word) =>
    (front.behind[0]?.logs ?? []).filter((line) => line.includes(`"msg":"${word}"`));
  const read = async () => {
    await who.ask("GET /api/v1/me/feed?language=hi");
    await who.ask("GET /api/v1/me/feed?language=hi");
  };
  /** Reads on until the line is there. @param {string} word */
  const heard = (word) =>
    until(MINUTE, async () => {
      await read();
      return lines(word).length > 0;
    });
  await front.app.s.seed("alter table app.choices rename to choices_away");
  const alarm = await heard("feed_fallback");
  assert.match(lines("feed_fallback")[0] ?? "", /"share":(?:0\.\d+|1),"answers":\d+/u);
  await heard("feed_ranking_off");
  await front.app.s.seed("alter table app.choices_away rename to choices");
  const clear = await heard("feed_fallback_over");
  assert.deepEqual([lines("feed_fallback").length, lines("feed_fallback_over").length], [1, 1]);
  t.diagnostic(`alarm after ${alarm} ms, all clear ${clear} ms after the cure`);
});

test("VD-424.05 with the database dead, 20 dramas are stopped by hand: no card and no file of them after a minute", async (t) => {
  await front.halt();
  const some = dramas.slice(20, 40);
  const own = `dramas/${some[0] ?? ""}`;
  await front.text(own);
  await gone(t, some, async () => {
    front.app.line.close();
    for (const name of some) await stop(name);
  });
  const { status, body } = await front.pages.get(own);
  assert.deepEqual([status, JSON.parse(body.toString()).reason], [410, "unavailable"]);
});
const stop = (/** @type {string} */ name) =>
  blockNow(front.shelf.outside, { kind: "drama", name, hours: 24, by: "staff-7", why: "case 12" });

test("VD-424.05 with the API gone too, the files of a drama that is stopped by hand are refused all the same", async () => {
  await front.behind[0]?.stop();
  const cards = (await Promise.all([2, 3, 4].map((n) => front.cards(PAGES[n] ?? "")))).flat();
  const [mine, other] = [first, others[0]].map((id) => cards.find((card) => card.id === id));
  assert.ok(mine && other);
  assert.deepEqual(await front.plays(mine), [200, 200]);
  await stop(first);
  const took = await until(20_000, async () => (await front.plays(mine)).every((s) => s === 403));
  assert.ok(took < MINUTE);
  assert.deepEqual(await front.plays(other), [200, 200]);
});
