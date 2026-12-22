// VD-523.02, VD-523.03: a thousand people vote at once, and nobody reads a number too early.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { foldCounts, recount } from "../../apps/worker/dist/src/social/counts.js";
import { settled } from "./edge-copy.ts";
import { at, items, stage } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @type {import("./social-world.ts").World} */
let w;
/** @type {import("./social-world.ts").Named} */
let creator;
before(async () => {
  ({ w, creator } = await stage("postvote", "app.votes"));
});
after(async () => {
  await w.close();
});

const CHOICES = ["The aunt", "The driver", "Nobody"];
async function poll() {
  const [id, closes_at] = [randomUUID(), new Date(Date.now() + 86_400_000).toISOString()];
  const body = { text: "Who is the killer?", choices: CHOICES, closes_at };
  assert.equal((await w.call(`PUT /api/v1/creator/posts/${id}`, creator, body)).status, 200);
  return id;
}
/** @param {Person} me @param {string} id @param {number} choice */
const vote = (me, id, choice) => w.call(`PUT /api/v1/me/polls/${id}`, me, { choice });
/** @param {Person} [who] */
const page = (who) => w.call(`GET /api/v1/public/channels/${creator.channel}/posts`, who);
/** @param {Person} me @param {string} id */
const mine = async (me, id) =>
  items((await w.call(`GET /api/v1/me/polls?ids=${id}`, me)).body)[0] ?? null;
/** A few at a time: a test is not a load run. @template T, R @param {T[]} list @param {number} size @param {(one: T, n: number) => Promise<R>} work */
async function waves(list, size, work) {
  /** @type {R[]} */
  const done = [];
  for (let n = 0; n < list.length; n += size)
    done.push(...(await Promise.all(list.slice(n, n + size).map((one, k) => work(one, n + k)))));
  return done;
}

test("1,000 voters with 20 repeats at once and 300 changes: 1,000 rows and totals equal to the recount", async () => {
  const id = await poll();
  const people = await waves(Array.from({ length: 1000 }), 20, () => w.person());
  const answers = await waves(people, 10, (me, n) =>
    Promise.all(Array.from({ length: 20 }, () => vote(me, id, 1 + (n % 3)))),
  );
  assert.ok(answers.flat().every((answer) => answer.status === 200));
  assert.equal(answers.flat().length, 20_000);
  await waves(people.slice(0, 300), 50, async (me, n) => {
    assert.equal((await vote(me, id, 1 + ((n + 1) % 3))).status, 200);
  });
  await foldCounts(w.work);
  assert.equal(await w.count("select count(*) n from app.votes where target_id = $1", [id]), 1000);
  const last = people.map((_, n) => (n < 300 ? n + 1 : n) % 3);
  const kept = [0, 1, 2].map((choice) => last.filter((one) => one === choice).length);
  assert.deepEqual(at(await mine(creator, id), "votes"), kept);
  assert.equal(await recount(w.work), 0, "the recount finds nothing to put right");
});

test("no number reaches a guest or somebody who has not voted; the page is the same for all; totals with percent come after the vote or the close", async () => {
  const id = await poll();
  const [voter, other, watcher] = [await w.person(), await w.person(), await w.person()];
  await vote(voter, id, 1);
  for (let n = 0; n < 2; n += 1) await vote(await w.person(), id, 2 + n);
  await foldCounts(w.work);
  await settled(page, (text) => text.includes(id));
  const texts = new Set();
  for (const who of [undefined, voter, other, watcher, creator]) texts.add((await page(who)).text);
  assert.equal(texts.size, 1, "guest, voter, non-voter and creator read the same bytes");
  const post = items((await page()).body).find((entry) => at(entry, "id") === id) ?? null;
  assert.deepEqual([at(post, "votes"), at(post, "percent")], [null, null]);
  const names = ["id", "publish_at", "closes_at"]; // an id and two times: everything else is told without a digit
  const told = JSON.stringify(post, (key, value) => (names.includes(key) ? "" : value));
  assert.doesNotMatch(told, /\d/u, "no number at all");
  assert.deepEqual(await mine(watcher, id), { id, choice: null, votes: null, percent: null });
  const own = { id, choice: 1, votes: [1, 1, 1], percent: [34, 33, 33] };
  assert.deepEqual(await mine(voter, id), own);
  await w.admin.query("update app.posts set closes_at = now() where id = $1", [id]);
  assert.deepEqual(await mine(watcher, id), { ...own, choice: null });
  const totals = '"votes":[1,1,1]';
  const closed = await settled(page, (text) => text.includes(totals));
  assert.match(closed.text, /"percent":\[34,33,33\]/u);
  assert.equal(closed.text, (await page(watcher)).text);
});
