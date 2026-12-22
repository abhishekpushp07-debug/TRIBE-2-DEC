// VD-609.03, VD-609.09 (plan 07): what stands on the end card of a drama, inside the one answer that everyone reads.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";
import { FeedApp } from "./feed-app.ts";
import { force, plant, times } from "./feed-world.ts";

const edge = {
  EDGE_SUPPLIER: "bunny",
  EDGE_BASE_URL: "https://edge.example",
  EDGE_SIGNING_KEY: "a-zone-key-for-tests",
};
const app = await FeedApp.open("end_card", (env) => startApi({ ...env, ...edge }), buildFeed);
after(() => app.close());
const PAGE = "GET /api/v1/public/dramas";
/** @param {string} id */
async function page(id) {
  const answer = await app.call(`${PAGE}/${id}`);
  assert.equal(answer.status, 200, answer.text);
  return answer;
}
/** The dramas on the end card, in their order. @param {string} id @returns {Promise<string[]>} */
const card = async (id) => (await page(id)).body.end_card.map((one) => one.id);
/** The card of a drama as soon as `gone` is not on it, and when that was. @param {string} drama @param {string} gone */
async function cardWithout(drama, gone) {
  for (;;) {
    const dramas = await card(drama);
    if (!dramas.includes(gone)) return { dramas, at: performance.now() };
    await new Promise((done) => setTimeout(done, 100));
  }
}
/** How long an answer may be kept on its way, in seconds. @param {Headers} headers */
function kept(headers) {
  const rule = headers.get("cache-control") ?? "";
  const ages = ["max-age", "s-maxage", "stale-while-revalidate"];
  const found = ages.map((name) => new RegExp(`(?<![\\w-])${name}=(\\d+)`, "u").exec(rule)?.[1]);
  return found.reduce((sum, seconds) => sum + Number(seconds), 0);
}

test("VD-609.03 with no other drama anywhere the end card is empty, which means home", async () => {
  const [alone = ""] = await plant(app.s, [{ channel: app.channel(99) }]);
  await app.build(0);
  assert.deepEqual((await page(alone)).body.end_card, []);
});

test("VD-609.03 hide the picked drama 20 times: 20 cards show the channel's newest live drama within 60 s", async () => {
  const channels = times(20, (i) => app.channel(i));
  const rows = channels.flatMap((channel) => [30, 20, 10].map((minutes) => ({ channel, minutes })));
  const ids = await plant(app.s, rows);
  const sets = channels.map((_, i) => ids.slice(i * 3, i * 3 + 3));
  for (const [drama, picked] of sets)
    await app.s.seed("update app.dramas set next_drama_id = $2 where id = $1", [drama, picked]);
  await app.build(11); // a list changes at most once in 10 minutes
  for (const [drama = "", picked, newest] of sets) {
    const [first, second, third] = await card(drama);
    assert.deepEqual([first, second], [picked, newest], "the pick, then the newest");
    assert.ok(
      third !== undefined && ![drama, picked, newest].includes(third),
      "then a related one",
    );
  }
  const from = performance.now();
  for (const [, picked] of sets)
    await app.s.seed("update app.dramas set state = 'hidden' where id = $1", [picked]);
  const cards = await Promise.all(
    sets.map(([drama = "", picked = ""]) => cardWithout(drama, picked)),
  );
  cards.forEach(({ dramas }, i) => {
    assert.equal(dramas[0], sets[i]?.[2]);
    assert.equal(dramas.length, 3, "never fewer while there are others");
  });
  const { headers } = await page(sets[0]?.[0] ?? "");
  const slowest = (Math.max(...cards.map(({ at }) => at)) - from) / 1000 + kept(headers);
  console.log(`20 of 20 changed; oldest copy on a phone ${slowest.toFixed(1)} s`);
  assert.equal(cards.length, 20);
  assert.ok(slowest < 60, `${slowest} s`);
});

test("VD-609.03 a channel with one drama shows three related ones, each of them live and playable", async () => {
  const [only = ""] = await plant(app.s, [{ channel: app.channel(50) }]);
  const shown = await card(only);
  assert.equal(new Set(shown).size, 3);
  assert.ok(!shown.includes(only));
  for (const id of shown) {
    const { body } = await page(id);
    assert.equal(body.episodes[0]?.number, 1);
  }
});

test("VD-609.03 held, unlisted, unfinished and UA16 dramas never stand on the card by themselves; a picked UA16 drama has no picture", async () => {
  const channel = app.channel(60);
  const rows = times(6, (i) => ({ channel, minutes: 10 + i }));
  const [good = "", held, unlisted, unfinished, adult = "", drama = ""] = await plant(app.s, rows);
  await force(app.s, "update app.dramas set held = true where id = $1", [held]);
  await force(app.s, "update app.dramas set listed = false where id = $1", [unlisted]);
  await force(app.s, "update app.episodes set media_id = null where drama_id = $1", [unfinished]);
  await force(app.s, "update app.dramas set rating = 'UA16' where id = $1", [adult]);
  assert.equal((await card(drama))[0], good);
  await force(app.s, "update app.dramas set listed = false where id = $1", [good]);
  const other = await plant(app.s, [{ channel, minutes: 5000 }]);
  assert.equal((await card(other[0] ?? "")).includes(adult), false);
  await app.s.seed("update app.dramas set next_drama_id = $2 where id = $1", [drama, adult]);
  await new Promise((done) => setTimeout(done, 6000)); // an answer of this process lives up to 5 s
  await page(drama);
  await new Promise((done) => setTimeout(done, 500));
  const [first] = (await page(drama)).body.end_card;
  assert.deepEqual([first?.id, first?.rating, first?.cover.play], [adult, "UA16", null]);
});

test("VD-609.09 the end card is part of the one shared answer, names what a card needs and no more, and adds under 2 KB", async () => {
  const [id = ""] = await plant(app.s, [{ channel: app.channel(70) }]);
  const { body, text } = await page(id);
  const { end_card: shown, ...rest } = body;
  assert.equal(shown.length, 3);
  for (const one of shown) {
    assert.match(one.cover.play.base, new RegExp(`^https://edge\\.example/c/${one.id}/`, "u"));
    assert.deepEqual(Object.keys(one).toSorted(), ["channel", "cover", "id", "rating", "title"]);
    assert.deepEqual(Object.keys(one.channel).toSorted(), ["handle", "id", "name"]);
  }
  const grown = Buffer.byteLength(text) - Buffer.byteLength(JSON.stringify(rest));
  console.log(`the end card adds ${grown} bytes`);
  assert.ok(grown < 2048, `${grown} bytes`);
});
