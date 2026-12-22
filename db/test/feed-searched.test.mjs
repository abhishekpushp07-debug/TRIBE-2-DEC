// VD-418.10, VD-418.06, VD-418.04 (plan 07): what a member searched for steers his own feed, for as long as he keeps it.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { GENRES } from "@tribe/validators";
import { FeedApp } from "./feed-app.ts";
import { Member, longer, standInTaste } from "./feed-member.ts";
import { plant, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("feed_searched", startApi, buildFeed);
after(() => app.close());
await standInTaste(app.s);
/** 700 dramas of 100 channels: number i has genre i % 14. */
const dramas = await plant(
  app.s,
  times(700, (i) => ({
    channel: app.channel(i * 37),
    genres: [GENRES[i % 14] ?? ""],
    minutes: 5000 + i,
  })),
);
await longer(app.s, dramas.slice(0, 20), 2);
await app.build(0);
/** How many of the first 100 are of this genre. @param {readonly string[]} ids @param {string} genre */
const share = (ids, genre) =>
  ids.slice(0, 100).filter((id) => GENRES[dramas.indexOf(id) % 14] === genre).length;
/** Three different words for one genre, the last in Hindi. */
const HORROR = ["bhoot wali kahani", "Horror", "डरावनी"];

/** @param {Member} who @param {string} path @param {object} body */
async function send(who, path, body) {
  const { status, text } = await who.ask(`POST /api/v1/me/searches${path}`, body);
  assert.equal(status, 200, text);
}
/** One a second, the last of them `ago` seconds ago. @param {Member} who @param {readonly string[]} words @param {number} [ago] */
const search = (who, words, ago = 0) =>
  send(who, "", {
    language: "hi",
    searches: words.map((word, n) => ({ word, ago: ago + words.length - n, empty: false })),
  });

/** The order of somebody who said yes and never did anything. @type {readonly string[]} */
let plain;
before(async () => {
  plain = (await (await Member.join(app, true)).mine()).ids;
});

test("VD-418.10 three searches for a genre lift it for the one who made them, not for another; removed one by one it falls back", async () => {
  const [a, b] = [await Member.join(app, true), await Member.join(app, true)];
  assert.deepEqual([(await a.mine()).ids, (await b.mine()).ids], [plain, plain]);
  const shares = [share(plain, "horror")];
  for (const word of HORROR) {
    await search(a, [word]);
    shares.push(share((await a.mine()).ids, "horror"));
  }
  assert.ok((shares[3] ?? 0) >= 3 * Math.max(1, shares[0] ?? 0), `of 100: ${shares.join(", ")}`);
  assert.deepEqual((await b.mine()).ids, plain, "the same words in no other feed");
  await search(b, ["kuch aur", "raat ka safar"]);
  assert.deepEqual((await b.mine()).ids, plain, "words that name no genre move nothing");
  for (const word of HORROR) await send(a, "/clear", { word });
  assert.deepEqual((await a.mine()).ids, plain);
});

test("VD-418.10 the newest wish weighs most, and beside what was watched a search is a small one", async () => {
  const who = await Member.join(app, true);
  await search(who, ["comedy", "funny"], 5 * 86_400);
  await search(who, ["bhakti"]);
  const { ids } = await who.mine();
  assert.ok(share(ids, "comedy") > share(ids, "devotional"), "two of five days ago above one");
  assert.ok(share(ids, "devotional") > share(plain, "devotional"));
  const crime = dramas.filter((_, i) => GENRES[i % 14] === "crime").slice(0, 3);
  await who.watch(crime, { seconds: "all" });
  const next = (await who.mine()).ids;
  assert.ok(share(next, "crime") > share(next, "comedy"));
});

test("VD-418.10 without a yes to suggestions, and after it is taken back, a search moves nothing", async () => {
  const [no, back] = [await Member.join(app), await Member.join(app, true)];
  for (const who of [no, back]) await search(who, HORROR);
  assert.deepEqual((await no.mine()).ids, plain);
  assert.notDeepEqual((await back.mine()).ids, plain);
  await app.s.seed("delete from app.stand_yes where account_id = $1", [back.account.id]);
  assert.deepEqual((await back.mine()).ids, plain);
});

test("VD-418.06 while the searches are paused 100 of them leave the feed as it is", async () => {
  const who = await Member.join(app, true);
  await search(who, ["horror"]);
  const { ids } = await who.mine();
  assert.notDeepEqual(ids, plain);
  assert.equal((await who.ask("PUT /api/v1/me/searches/settings", { paused: true })).status, 200);
  for (let n = 0; n < 2; n += 1)
    await search(
      who,
      times(50, (i) => `comedy funny ${n * 50 + i}`),
    );
  assert.deepEqual((await who.mine()).ids, ids);
});

test("VD-418.04 after 100 searches are cleared the feed is that of somebody who never searched, also when 20 come late, and none is ever a reason in it", async () => {
  const who = await Member.join(app, true);
  const hundred = times(100, (n) => `${n % 2 === 0 ? "horror" : "comedy"} gupt ${n}`);
  await search(who, hundred.slice(0, 50), 110);
  await search(who, hundred.slice(50), 60);
  const seen = await who.mine();
  assert.ok(share(seen.ids, "horror") > share(plain, "horror"));
  assert.ok(seen.body.lists.every(({ because }) => because === null));
  assert.doesNotMatch(JSON.stringify(seen.body), /gupt/u);
  await send(who, "/clear", { range: "all" });
  await search(who, hundred.slice(0, 20), 30);
  const { body, ids } = await who.mine();
  assert.deepEqual(ids, plain);
  assert.ok(body.lists.every(({ because }) => because === null));
});
