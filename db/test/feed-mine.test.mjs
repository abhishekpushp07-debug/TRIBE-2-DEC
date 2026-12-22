// VD-405, VD-406, VD-407 (plan 07): the personal order as an answer: what moves it, what may not, and who reads it.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { GENRES } from "@tribe/validators";
import { FeedApp } from "./feed-app.ts";
import { Member, ask, longer, publishPrivacy } from "./feed-member.ts";
import { force, plant, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("feed_mine", startApi, buildFeed);
after(() => app.close());
await publishPrivacy(app.s);
/** 700 dramas of 100 channels: number i has genre i % 14. */
const dramas = await plant(
  app.s,
  times(700, (i) => ({
    channel: app.channel(i * 37),
    genres: [GENRES[i % 14] ?? ""],
    minutes: 5000 + i,
  })),
);
await longer(app.s, dramas.slice(0, 60), 3);
await app.build(0);
const drama = (/** @type {number} */ i) => dramas[i] ?? "";
/** How many of the first 100 have this genre. @param {readonly string[]} ids @param {string} genre */
const share = (ids, genre) =>
  ids.slice(0, 100).filter((id) => GENRES[dramas.indexOf(id) % 14] === genre).length;
/** The order of somebody the server knows nothing about. @type {Awaited<ReturnType<Member["mine"]>>} */
let plain;
before(async () => {
  await app.s.seed("update app.dramas set title = 'Raat Rani' where id = $1", [drama(304)]);
  plain = await (await Member.join(app)).mine();
});

/** Five viewers' acts through their real routes, and what the order must show at the next refresh. */
const ACTS = {
  finished: {
    act: (/** @type {Member} */ m) => m.play([drama(3)]),
    moved: (/** @type {string[]} */ ids) => share(ids, "thriller") > share(plain.ids, "thriller"),
  },
  follow: {
    act: (/** @type {Member} */ m) =>
      m.done(`PUT /api/v1/me/channels/${app.channel(399 * 37)}/follow`),
    moved: (/** @type {string[]} */ ids) =>
      ids.slice(0, 20).some((id) => dramas.indexOf(id) % 100 === 99),
  },
  like: {
    act: (/** @type {Member} */ m) => m.done(`PUT /api/v1/me/dramas/${drama(18)}/like`),
    moved: (/** @type {string[]} */ ids) => share(ids, "crime") > share(plain.ids, "crime"),
  },
  search: {
    act: (/** @type {Member} */ m) => m.search("raat raani"),
    moved: (/** @type {string[]} */ ids) => share(ids, "youth") > share(plain.ids, "youth"),
  },
  hide: {
    act: (/** @type {Member} */ m) => m.done(`PUT /api/v1/me/hides/dramas/${drama(0)}`),
    moved: (/** @type {string[]} */ ids) =>
      !ids.includes(drama(0)) && share(ids, "romance") < share(plain.ids, "romance"),
  },
};
for (const [name, { act, moved }] of Object.entries(ACTS))
  test(`VD-405.02 ${name}: one act through its real route moves the order the expected way at the next refresh`, async () => {
    const who = await Member.join(app, true);
    assert.deepEqual((await who.mine()).ids, plain.ids);
    assert.ok(!moved(plain.ids));
    await act(who);
    assert.ok(moved((await who.mine()).ids));
  });

test("VD-405.02 a like of an episode counts for its drama, and a word for a kind counts for that kind", async () => {
  const [liked, typed] = [await Member.join(app, true), await Member.join(app, true)];
  const [episode] = await app.s.seed(
    "select id from app.episodes where drama_id = $1 and number = 2",
    [drama(18)],
  );
  await liked.done(`PUT /api/v1/me/episodes/${String(episode?.id)}/like`);
  assert.ok(ACTS.like.moved((await liked.mine()).ids));
  await typed.search("Bhoot wali kahani");
  assert.ok(share((await typed.mine()).ids, "horror") > share(plain.ids, "horror"));
});

test("VD-405.07 the same viewer without a yes, with it and with it taken back: only the yes steers", async () => {
  const who = await Member.join(app);
  await who.play([drama(3), drama(17)]);
  await who.search("Raat Rani");
  await who.done(`PUT /api/v1/me/dramas/${drama(18)}/like`);
  await who.done(`PUT /api/v1/me/channels/${app.channel(399 * 37)}/follow`);
  assert.deepEqual((await who.mine()).ids, plain.ids, "he never said yes");
  await who.agree();
  const { ids } = await who.mine();
  for (const name of /** @type {const} */ (["finished", "like", "search", "follow"]))
    assert.ok(ACTS[name].moved(ids), name);
  await who.agree(false);
  const from = performance.now();
  assert.deepEqual((await who.mine()).ids, plain.ids, "he took it back");
  assert.ok(performance.now() - from < 60_000);
  const other = await Member.join(app);
  await other.agree(false);
  await other.play([drama(3)]);
  assert.deepEqual((await other.mine()).ids, plain.ids, "he said no");
});

test("VD-405.02, VD-422.01 chosen genres lead at the next refresh, with no yes at all", async () => {
  const who = await Member.join(app);
  const chosen_at = new Date().toISOString();
  await who.ask("PUT /api/v1/me/choices", { languages: ["hi"], genres: ["horror"], chosen_at });
  const { ids } = await who.mine();
  assert.ok(share(ids.slice(0, 20), "horror") >= 16);
});

test("VD-405.08 history cleared on one phone stops steering the other; what plays during a pause changes nothing", async () => {
  const who = await Member.join(app, true);
  await who.play(dramas.slice(0, 30));
  assert.notDeepEqual((await who.mine()).ids, plain.ids);
  await who.done("DELETE /api/v1/viewer/history");
  // The other phone has a ticket of its own and the same account.
  assert.deepEqual((await who.mine()).ids, plain.ids, "as if he had never watched");
  await who.done("PUT /api/v1/viewer/history/paused", { paused: true });
  await who.play(dramas.slice(30, 50));
  assert.deepEqual((await who.mine()).ids, plain.ids, "nothing of the pause");
  await who.done("PUT /api/v1/viewer/history/paused", { paused: false });
  await who.play(dramas.slice(0, 3));
  assert.notDeepEqual((await who.mine()).ids, plain.ids, "what he watches after it steers again");
});

test("VD-405.03 the answer is numbers for this viewer only: small, never stored, refused without a session", async () => {
  const read = async (/** @type {number} */ i) => {
    const one = await Member.join(app, i % 2 === 0);
    await one.watch([drama(i % 40)], { seconds: "all" });
    const answer = await one.ask("GET /api/v1/me/feed?language=hi");
    assert.deepEqual([answer.status, answer.headers.get("cache-control")], [200, "no-store"]);
    const { length } = answer.body.places;
    assert.ok(answer.text.length < 4096 && length > 0 && length <= 200, `viewer ${i}`);
    assert.doesNotMatch(answer.text, /[0-9a-f]{8}-[0-9a-f]{4}/u, "no id, no card");
  };
  for (let done = 0; done < 100; done += 10) await Promise.all(times(10, (i) => read(done + i)));
  const who = await Member.join(app);
  assert.equal((await ask(app, "GET /api/v1/me/feed?language=hi")).status, 401);
  assert.equal((await who.ask("GET /api/v1/me/feed?language=xx")).status, 400);
  assert.equal((await who.ask("GET /api/v1/me/feed")).status, 400);
  await app.s.seed("update app.sessions set revoked_at = now() where account_id = $1", [
    who.account.id,
  ]);
  const late = await who.ask("GET /api/v1/me/feed?language=hi");
  assert.deepEqual([late.status, late.body.code], [401, "SESSION_EXPIRED"]);
});

test("VD-406.03 what was finished or swiped past on one phone is not in the first 200 on the other", async () => {
  const who = await Member.join(app, true);
  const first = (await who.mine()).ids;
  await who.watch(first.slice(0, 3), { seconds: "all" });
  await who.watch(first.slice(3, 23), { seconds: 4 });
  const { ids } = await who.mine();
  assert.equal(ids.length, 200);
  assert.deepEqual(
    ids.filter((id) => first.slice(0, 23).includes(id)),
    [],
  );
});

test("VD-406.05 a finished drama comes back in front when it has a new episode", async () => {
  const [who, other] = [await Member.join(app, true), await Member.join(app, true)];
  for (const m of [who, other])
    for (const number of [1, 2, 3])
      await m.watch([drama(1), drama(2)], { number, seconds: "all", minutes: 60 });
  assert.ok(!(await who.mine()).ids.some((id) => id === drama(1) || id === drama(2)));
  await force(
    app.s,
    `insert into app.episodes (drama_id, owner_id, number, state, published_at, media_id)
     select drama_id, owner_id, 4, 'published', now(), media_id from app.episodes where drama_id = $1 and number = 3`,
    [drama(1)],
  );
  const { ids } = await who.mine();
  assert.ok(ids.slice(0, 20).includes(drama(1)));
  assert.ok(!ids.includes(drama(2)));
});

test("VD-407.02, VD-407.03, VD-407.09 hidden dramas and channels never come, also later ones; only a dislike lowers a kind", async () => {
  const [who, seen] = [await Member.join(app), await Member.join(app)];
  const romance = [0, 14, 28].map(drama);
  for (const id of romance) {
    await who.ask(`PUT /api/v1/me/hides/dramas/${id}`, { reason: "kind" });
    await seen.ask(`PUT /api/v1/me/hides/dramas/${id}`, { reason: "seen" });
  }
  await who.ask(`PUT /api/v1/me/hides/channels/${app.channel(5 * 37)}`);
  const late = await plant(
    app.s,
    times(5, () => ({ channel: app.channel(5 * 37), genres: ["family"], minutes: 0 })),
  );
  await app.build(30);
  await new Promise((done) => setTimeout(done, 10_500)); // the API reads the shared lists again after ten seconds,
  await who.mine(); // and the first reader after that still gets the old ones
  await new Promise((done) => setTimeout(done, 1000));
  const [after3, other] = [(await who.mine()).ids, (await seen.mine()).ids];
  const gone = new Set([...romance, ...late, ...dramas.filter((_, i) => i % 100 === 5)]);
  assert.deepEqual(
    after3.filter((id) => gone.has(id)),
    [],
  );
  assert.deepEqual(
    other.filter((id) => romance.includes(id)),
    [],
  );
  // Against the same order without the three themselves.
  const { ids } = await (await Member.join(app)).mine();
  const base = share(
    ids.filter((id) => !romance.includes(id)),
    "romance",
  );
  assert.ok(share(after3, "romance") <= base * 0.7, "the kind is lowered");
  assert.ok(share(other, "romance") >= base * 0.95, "seen before lowers nothing");
});

test("VD-405.12 a row says which drama it follows from, until that drama is hidden", async () => {
  const who = await Member.join(app, true);
  await who.watch([drama(17)], { seconds: "all" });
  const because = async () =>
    (await who.mine()).body.lists.flatMap((l) => (l.because === null ? [] : [l.because]));
  assert.deepEqual(await because(), ["Drama 17"]);
  await who.ask(`PUT /api/v1/me/hides/dramas/${drama(17)}`);
  assert.deepEqual(await because(), []);
});
