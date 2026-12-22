// VD-510.01, VD-510.02, VD-510.09, VD-510.10: likes of episodes and comments from two phones, my own marks for the cards of a
// page, and how many likes a minute one account may change.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { counting, pick, story, times, twoPhones } from "./numbers-lab.ts";
import { at, items, World } from "./social-world.ts";
import { wire } from "./wire.ts";
import { urls } from "../testdb.mjs";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {World} */
let w;
before(async () => {
  w = await World.open("likestaps", "app.marks");
});
after(async () => {
  await w.close();
});
/** The rows of one person on one target. @param {string} target @param {Person} who */
const rows = (target, who) =>
  w.count("select count(*) n from app.marks where target_id = $1 and account_id = $2", [
    target,
    who.id,
  ]);

/** Two phones of one person tap one episode at once; the last tap comes after the others. Returns the rows it leaves.
 * @param {string} episode */
async function run(episode) {
  const phones = await twoPhones(w);
  const tap = (/** @type {string} */ verb) =>
    w.call(`${verb} /api/v1/me/episodes/${episode}/like`, pick(phones));
  const taps = times(Math.floor(Math.random() * 10), () => pick(["PUT", "DELETE"]));
  await Promise.all(taps.map(tap));
  const last = pick(["PUT", "DELETE"]);
  assert.equal((await tap(last)).status, 200);
  const count = await rows(episode, phones[0]);
  assert.equal(count, last === "PUT" ? 1 : 0, `${taps.length} taps, then ${last}`);
  for (const phone of phones) {
    const mine = await w.call(`GET /api/v1/me/reactions?ids=${episode}`, phone);
    assert.partialDeepStrictEqual(items(mine.body), [{ id: episode, like: last === "PUT" }]);
  }
  return count;
}

test("VD-510.01 200 runs of 1 to 10 taps from two phones: one row or none, as the last tap says", async () => {
  const { episodes, episode: hidden } = await story(w, 10);
  let hearts = 0;
  for (let n = 0; n < 200; n += 10)
    for (const count of await Promise.all(episodes.map(run))) hearts += count;
  const total = "select count(*) n from app.marks where target_id = any ($1)";
  assert.equal(await w.count(total, [episodes]), hearts);
  await w.admin.query("update app.episodes set state = 'hidden' where id = $1", [hidden]);
  const me = await w.person();
  assert.equal((await w.call(`PUT /api/v1/me/episodes/${hidden}/like`, me)).status, 404);
  assert.equal(await rows(hidden, me), 0);
});

const like = (/** @type {string} */ comment) => `/api/v1/me/comments/${comment}/like`;
test("VD-510.02 a comment takes likes by the same path; what is not shown takes one from its writer alone", async () => {
  const [creator, writer, reader] = [await w.person(), await w.named(), await w.person()];
  const [episode = ""] = (await w.drama(creator, 1)).episodes;
  const text = await w.said(writer, episode, "a fine scene");
  for (let round = 0; round < 5; round += 1) {
    const both = times(5, () => ["PUT", "DELETE"]).flat();
    const done = await Promise.all(both.map((verb) => w.call(`${verb} ${like(text)}`, reader)));
    assert.deepEqual(new Set(done.map((answer) => answer.status)), new Set([200]));
    assert.ok((await rows(text, reader)) <= 1);
  }
  for (const [n, verb] of ["DELETE", "PUT"].entries()) {
    await w.call(`${verb} ${like(text)}`, reader);
    assert.equal(await rows(text, reader), n);
    await counting.foldCounts(w.work);
    const open = await w.call(`GET /api/v1/public/comments/${text}`);
    assert.equal(at(open.body, "comment", "likes"), n);
  }
  for (const state of ["held", "hidden", "deleted"]) {
    const id = await w.said(writer, episode, `another fine scene, number ${state}`);
    await w.admin.query(
      `update app.comments set state = $2, reason = case when $2 = 'held' then 'LINK' end,
         body = case when $2 = 'deleted' then '' else body end, plain = case when $2 = 'deleted' then '' else plain end where id = $1`,
      [id, state],
    );
    for (const stranger of [reader, creator]) {
      const answer = await w.call(`PUT ${like(id)}`, stranger);
      assert.deepEqual([answer.status, await rows(id, stranger)], [404, 0], state);
    }
    const own = await w.call(`PUT ${like(id)}`, writer);
    assert.equal(own.status, state === "deleted" ? 404 : 200, `the writer, ${state}`);
  }
});

test("VD-510.09 my marks for 50 cards are one statement in one private answer, and nobody else's", async (t) => {
  const line = await wire(urls(w.name).app_user, "app.marks");
  const twin = await w.twin({ DATABASE_URL: line.url });
  t.after(async () => {
    await twin.stop();
    line.close();
  });
  const { episode, episodes } = await story(w, 51);
  const cards = episodes.slice(0, 50);
  const [me, other] = [await w.person(), await w.person()];
  const liked = cards.filter((_, n) => n % 3 === 0);
  for (const id of liked) await w.call(`PUT /api/v1/me/episodes/${id}/like`, me);
  const read = (/** @type {readonly string[]} */ ids, /** @type {Person | null} */ who) =>
    w.call(`GET ${twin.url}/api/v1/me/reactions?ids=${ids.join(",")}`, who);
  const mine = await read(cards, me);
  assert.equal(line.sent(), 1, "one statement reads the marks");
  assert.equal(mine.headers.get("cache-control"), "no-store");
  assert.deepEqual(
    items(mine.body).map((card) => [at(card, "id"), at(card, "like")]),
    cards.map((id) => [id, liked.includes(id)]),
  );
  const refused = await read(episodes, me);
  assert.deepEqual([refused.status, at(refused.body, "code")], [400, "VALIDATION_FAILED"]);
  const theirs = items((await read(cards, other)).body);
  assert.equal(theirs.length, 50);
  assert.ok(theirs.every((card) => at(card, "like") === false && at(card, "save") === false));
  await w.admin.query("update app.sessions set revoked_at = now() where id = $1", [me.session]);
  const ended = await read(cards, me);
  assert.deepEqual([ended.status, at(ended.body, "code")], [401, "SESSION_EXPIRED"]);
  assert.equal((await read([episode], null)).status, 401);
});

test("VD-510.10 300 likes in a minute over two processes: 60 go through, the rest wait with a time", async (t) => {
  const [me, { episodes }] = [await w.person(), await story(w, 300)];
  const twin = await w.twin();
  t.after(() => twin.stop());
  const second = new Date().getSeconds();
  if (second > 45) await new Promise((done) => setTimeout(done, (61 - second) * 1000));
  /** @param {string} id @param {number} n */
  const tap = (id, n) =>
    w.call(`PUT ${n % 2 === 0 ? twin.url : w.api.url}/api/v1/me/episodes/${id}/like`, me);
  const answers = [];
  for (let n = 0; n < 300; n += 20)
    answers.push(...(await Promise.all(episodes.slice(n, n + 20).map(tap))));
  const refused = answers.filter((answer) => answer.status === 429);
  assert.equal(answers.filter((answer) => answer.status === 200).length, 60);
  assert.equal(refused.length, 240);
  for (const { headers, body } of refused) {
    assert.equal(at(body, "code"), "RATE_LIMITED");
    const wait = Number(headers.get("retry-after"));
    assert.ok(wait >= 1 && wait <= 60, `${wait}`);
  }
  const all = "select count(*) n from app.marks where account_id = $1";
  assert.equal(await w.count(all, [me.id]), 60);
});
