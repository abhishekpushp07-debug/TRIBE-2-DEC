// VD-523.09: a post is reported like an episode, signed in or not, and what staff take down is gone for everybody within a
// minute while its creator reads the rule.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { edgeCopy } from "./edge-copy.ts";
import { pause } from "./outbox-kit.ts";
import { served } from "./safety-api.ts";
import { rowsOf } from "./safety-kit.ts";

const { db, api, call, close } = await served("postsafe");
after(close);

/** A creator with a public name. */
async function creator() {
  const who = await db.person();
  const sql = "insert into app.channels (owner_id, name) values ($1, 'Test') returning id";
  const [row] = await db.admin(sql, [who.id]);
  return { ...who, channel: String(row?.id) };
}
/** @param {{ token: string }} who @param {string} text */
async function post(who, text, more = {}) {
  const id = randomUUID();
  const made = await call(`PUT /creator/posts/${id}`, { text, ...more }, who);
  assert.equal(made.status, 200, JSON.stringify(made.body));
  return id;
}
/** @param {string} id */
const report = (id, sender = {}, category = "harassment") =>
  call("POST /public/reports", { kind: "post", id, category, text: "look" }, sender);

test("a post is reported signed out and signed in; one that nobody could see looks like one that never was", async () => {
  const [me, reader] = [await creator(), await db.person()];
  const id = await post(me, "Come to my next show");
  for (const sender of [{}, reader]) {
    const filed = await report(id, sender);
    assert.equal(filed.status, 201, JSON.stringify(filed.body));
    assert.match(String(filed.body.receipt), /^R/u);
  }
  const cases = await db.admin("select seen from app.cases where target_id = $1", [id]);
  assert.deepEqual(cases, [{ seen: "Come to my next show" }], "one case with the words");
  const later = new Date(Date.now() + 3_600_000).toISOString();
  const hidden = [
    randomUUID(),
    await post(me, "Tomorrow", { publish_at: later }),
    await post(me, "Tu k a m i n a"),
  ];
  for (const unknown of hidden) assert.equal((await report(unknown)).status, 404);
});

/**
 * Waits until the post is there, or gone, at the edge, in Following and in the inbox of a follower whose bell is on All.
 * @param {{ token: string }} me @param {string} channel
 */
function places(me, channel) {
  const edge = edgeCopy(api.url);
  const [list, bell] = ["GET /me/following/posts", "GET /me/alerts"];
  const reads = {
    page: () => edge.read(`/api/v1/public/channels/${channel}/posts`),
    following: async () => JSON.stringify((await call(list, null, me)).body),
    alerts: async () => JSON.stringify((await call(bell, null, me)).body),
  };
  /** @param {string} id */
  return async (id, there = true) => {
    const from = performance.now();
    for (const [place, read] of Object.entries(reads))
      while ((await read()).includes(id) !== there) {
        assert.ok(performance.now() - from < 60_000, `${place}: 60 s are over`);
        await pause(200);
      }
  };
}
test("what staff hide is gone from the page, Following and the edge within 60 s, its creator reads the rule, and a lift brings it back", async () => {
  const [me, reader, staff] = [await creator(), await db.person(), await db.staff("reviewer")];
  await call(`PUT /me/channels/${me.channel}/follow`, { alerts: "all" }, reader);
  const text = "The aunt is a real person and lives here";
  const id = await post(me, text);
  const everywhere = places(reader, me.channel);
  await everywhere(id);
  await report(id, {}, "privacy");
  const [c] = await db.admin("select id, version from app.cases where target_id = $1", [id]);
  const file = `/staff/cases/${String(c?.id)}`;
  await call(`POST ${file}/claim`, { version: c?.version }, staff);
  const decision = { version: Number(c?.version) + 1, decision: "remove" };
  assert.equal((await call(`POST ${file}/decide`, decision, staff)).status, 200);
  await everywhere(id, false);

  const mine = rowsOf((await call("GET /creator/posts", null, me)).body.items);
  assert.partialDeepStrictEqual(mine[0], { id, state: "hidden", text });
  const edited = await call(`PUT /creator/posts/${id}`, { text: "All is well again" }, me);
  assert.equal(edited.body.state, "hidden", "an edit does not bring it back");
  const [notice] = rowsOf((await call("GET /me/notices", null, me)).body.items);
  assert.equal(notice?.kind, "removed");
  assert.match(JSON.stringify(notice.en), /your post.*private details/isu);
  assert.match(JSON.stringify(notice.hi), /पोस्ट.*निजी/su);

  const senior = await db.staff("senior");
  const [r] = await db.admin("select id from app.restrictions where target_id = $1", [id]);
  const lift = `POST /staff/restrictions/${String(r?.id)}/lift`;
  assert.equal((await call(lift, { why: "MISTAKE" }, senior)).status, 200);
  await everywhere(id);
});

test("a report of a child in danger hides a post before anybody has looked, and nobody else can hide one", async () => {
  const [me, rival] = [await creator(), await creator()];
  const id = await post(me, "Casting today");
  const update = "update app.posts set held = true where id = $1";
  for (const who of [me, rival])
    await assert.rejects(db.as(who.id, update, [id]), { code: "42501" });
  assert.equal((await report(id, {}, "child_safety")).status, 201);
  const mine = rowsOf((await call("GET /creator/posts", null, me)).body.items);
  assert.equal(mine[0]?.state, "hidden");
});
