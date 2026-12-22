// VD-405, VD-406, VD-407 (plan 07): the personal order as an answer: what moves it, what may not, and who reads it.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { GENRES } from "@tribe/validators";
import { FeedApp } from "./feed-app.ts";
import { Member, ask, longer, standInTaste } from "./feed-member.ts";
import { force, plant, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("feed_mine", startApi, buildFeed);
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
await longer(app.s, dramas.slice(0, 60), 3);
await app.build(0);
const drama = (/** @type {number} */ i) => dramas[i] ?? "";
/** How many of the first 100 have this genre. @param {readonly string[]} ids @param {string} genre */
const share = (ids, genre) =>
  ids.slice(0, 100).filter((id) => GENRES[dramas.indexOf(id) % 14] === genre).length;
/** The order of somebody the server knows nothing about. @type {Awaited<ReturnType<Member["mine"]>>} */
let plain;
before(async () => {
  plain = await (await Member.join(app)).mine();
});

test("VD-405.02, VD-405.07 with a yes each act moves the order; without one, or with it taken back, nothing does", async () => {
  /** @type {[string, (who: Member) => Promise<unknown>, (ids: string[]) => boolean][]} */
  const acts = [
    [
      "finished",
      (m) => m.watch([drama(3)], { seconds: "all" }),
      (ids) => share(ids, "thriller") > share(plain.ids, "thriller"),
    ],
    [
      "like",
      (m) => m.signal("like", { drama: drama(18) }),
      (ids) => share(ids, "crime") > share(plain.ids, "crime"),
    ],
    [
      "search",
      (m) => m.signal("search", { drama: drama(300) }),
      (ids) => share(ids, GENRES[300 % 14] ?? "") > share(plain.ids, GENRES[300 % 14] ?? ""),
    ],
    [
      "follow",
      (m) => m.signal("follow", { channel: app.channel(399 * 37) }),
      (ids) => ids.slice(0, 20).some((id) => dramas.indexOf(id) % 100 === 99),
    ],
  ];
  for (const [name, act, moved] of acts) {
    const [yes, no, back] = [
      await Member.join(app, true),
      await Member.join(app),
      await Member.join(app, true),
    ];
    for (const who of [yes, no, back]) await act(who);
    await app.s.seed("delete from app.stand_yes where account_id = $1", [back.account.id]);
    assert.ok(moved((await yes.mine()).ids), name);
    assert.deepEqual((await no.mine()).ids, plain.ids, `${name} without a yes`);
    assert.deepEqual((await back.mine()).ids, plain.ids, `${name} with the yes taken back`);
  }
});

test("VD-405.02, VD-422.01 chosen genres lead at the next refresh, with no yes at all", async () => {
  const who = await Member.join(app);
  const chosen_at = new Date().toISOString();
  await who.ask("PUT /api/v1/me/choices", { languages: ["hi"], genres: ["horror"], chosen_at });
  const { ids } = await who.mine();
  assert.ok(share(ids.slice(0, 20), "horror") >= 16);
});

test("VD-405.08 cleared history stops steering: the order is a new viewer's", async () => {
  const who = await Member.join(app, true);
  await who.watch(dramas.slice(0, 30), { seconds: "all", minutes: 5 });
  assert.notDeepEqual((await who.mine()).ids, plain.ids);
  await app.s.seed(
    "insert into app.watch_spans (viewer_id, kind, from_ms, until_ms) values ($1, 'clear', 0, extract(epoch from now()) * 1000 + 1)",
    [who.account.id],
  );
  assert.deepEqual((await who.mine()).ids, plain.ids);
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
