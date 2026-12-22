// VD-704.11: the words of a reported comment lie sealed with its case and nowhere else; a removed comment stays away.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { decide, lift } from "../../../db/test/removal-kit.ts";
import { served } from "../../../db/test/safety-api.ts";
import { named, owned, rowsOf } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";

const { db, call, close } = await served("holdscomment", { RATE_LIMIT_PER_MIN: "100000" });
after(close);

const settled = () => new Promise((done) => setTimeout(done, 1_300)); // a public page of comments is one second old at most
/** Every row of the whole database that holds these words, by table. @param {string} words */
async function copies(words) {
  const tables = await db.admin(
    "select c.oid::regclass::text as name from pg_class c where c.relnamespace = 'app'::regnamespace and c.relkind = 'r'",
  );
  /** @type {string[]} */
  const found = [];
  for (const { name } of tables) {
    const [n] = await db.admin(
      `select count(*)::int as n from ${String(name)} t where t::text like '%' || $1 || '%'`,
      [words],
    );
    if (Number(n?.n) > 0) found.push(String(name));
  }
  return found.sort();
}
/** A writer with a public name says something. @param {string} episode @param {string} text */
async function says(episode, text) {
  const { d, owner } = await owned(db, 0);
  await named(db, d);
  const id = randomUUID();
  assert.equal((await call(`POST /episodes/${episode}/comments`, { id, text }, owner)).status, 200);
  return { id, writer: owner };
}
/** @param {string} episode @param {string} id */
const answers = async (episode, id) => {
  const pages = [
    `/public/episodes/${episode}/comments`,
    `/public/episodes/${episode}/comments?order=newest`,
    `/public/comments/${id}`,
    `/public/comments/${id}/replies`,
  ];
  return JSON.stringify(
    await Promise.all(pages.map(async (path) => (await call(`GET ${path}`)).body)),
  );
};

/** @param {string} episode */
const listed = async (episode) => (await call(`GET /public/episodes/${episode}/comments`)).body;
const FIRST = "marker-first words";

test("a reported comment that its writer deletes: public answers hold none of it, the case shows it, day 181 erases it", async () => {
  const [d, reviewer] = [await db.drama(), await db.staff("reviewer")];
  await named(db, d);
  const episode = String(d.episodes[0]);
  const [bad, quiet] = [await says(episode, FIRST), await says(episode, "marker-quiet words")];
  const report = { kind: "comment", id: bad.id, category: "harassment" };
  assert.equal((await call("POST /public/reports", report)).status, 201);
  // Changed and reported again: both texts are what people complained about.
  const edit = { text: "marker-second words" };
  assert.equal((await call(`PATCH /me/comments/${bad.id}`, edit, bad.writer)).status, 200);
  assert.equal((await call("POST /public/reports", report)).status, 201);
  for (const { id, writer } of [bad, quiet])
    assert.equal((await call(`DELETE /me/comments/${id}`, null, writer)).status, 200);
  await settled();
  assert.doesNotMatch(await answers(episode, bad.id), /marker/);
  assert.deepEqual(await copies("marker-quiet"), [], "nobody reported it: no copy is left");
  const [c] = await db.admin("select id from app.cases where target_id = $1", [bad.id]);
  const page = async () =>
    JSON.stringify((await call(`GET /staff/cases/${String(c?.id)}`, null, reviewer)).body);
  assert.match(await page(), /marker-first words.*marker-second words/);
  const answered = await decide(call, [reviewer, c?.id], { decision: "answered" });
  assert.equal(answered.status, 200);
  await shift(db, 179).round();
  assert.match(await page(), /marker-first/, "day 179");
  await shift(db, 181).round();
  assert.doesNotMatch(await page(), /marker/, "day 181");
  assert.deepEqual([await copies("marker-first"), await copies("marker-second")], [[], []]);
});

test("a comment that staff removed is gone for everybody, and neither its writer nor the creator brings it back", async () => {
  const [{ d, owner }, reviewer, senior] = [
    await owned(db),
    await db.staff("reviewer"),
    await db.staff("senior"),
  ];
  await named(db, d);
  const episode = String(d.episodes[0]);
  const { id, writer } = await says(episode, "marker-removed words");
  const c = await db.report(id, "harassment", { kind: "comment" });
  assert.equal((await decide(call, [reviewer, c.id])).status, 200);
  await settled();
  assert.doesNotMatch(await answers(episode, id), /marker/);
  await call(`PATCH /me/comments/${id}`, { text: "marker-again words" }, writer);
  const pin = await call(`PUT /creator/comments/${id}/pin`, null, owner);
  assert.ok(pin.status >= 400, "not the creator's to show");
  await settled();
  assert.doesNotMatch(await answers(episode, id), /marker/);
  const desk = await call("GET /creator/comments", null, owner);
  assert.doesNotMatch(JSON.stringify(desk.body), /marker/);
  const [r] = await db.admin("select id from app.restrictions where case_id = $1", [c.id]);
  assert.equal((await lift(call, [senior, r?.id])).status, 200);
  await settled();
  assert.match(await answers(episode, id), /marker-again/, "its only reason ended");
  assert.equal(rowsOf((await listed(episode)).items).length, 1);
});
