// VD-810.06 (plan 07): how many cards of the following feed are new since this person last looked at it, on any of his phones.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { secondSession } from "./second-session.ts";
import { World, at } from "./social-world.ts";

/** @typedef {import("./social-world.ts").Person} Person */
/** @typedef {import("./social-world.ts").Drama} Drama */
const ROUTE = "/api/v1/me/following/seen";
/** @type {World} */
let w;
before(async () => {
  w = await World.open("following_seen", "app.inbox_seen");
});
after(async () => {
  await w.close();
});

/** @param {Person} who */
async function fresh(who) {
  const said = await w.call(`GET ${ROUTE}`, who);
  assert.equal(said.status, 200, said.text);
  return at(said.body, "new");
}
/** @param {Person} who @param {number} minutes */
async function look(who, minutes) {
  const seen_at = new Date(Date.now() + minutes * 60_000).toISOString();
  const said = await w.call(`PUT ${ROUTE}`, who, { seen_at });
  assert.equal(said.status, 200, said.text);
  return at(said.body, "new");
}
/** @param {Person} who @param {"dramas" | "channels"} kind @param {string} id */
async function follow(who, kind, id) {
  assert.equal((await w.call(`PUT /api/v1/me/${kind}/${id}/follow`, who, {})).status, 200);
  await w.admin.query(
    "update app.marks set created_at = now() - interval '20 days' where account_id = $1 and target_id = $2",
    [who.id, id],
  );
}
/** Every episode of a drama as if it had come out so many minutes ago. @param {Drama} drama @param {number[]} minutes */
async function out(drama, ...minutes) {
  const ago = drama.episodes.map((id, i) => [id, minutes[i] ?? 60 * 24 * 60]);
  await w.admin.query(
    `update app.releases r set released_at = now() - x.minutes * interval '1 minute'
     from json_to_recordset($1) as x(id uuid, minutes float) where r.episode_id = x.id`,
    [JSON.stringify(ago.map(([id, minutes]) => ({ id, minutes })))],
  );
}
/** A creator of his own for each drama. @param {number} episodes */
const drama = async (episodes) => w.drama(await w.person(), episodes);

test("VD-810.06 three new on two phones: opened on one it is 0 on the other, and an old mark brings nothing back", async () => {
  const a = await w.person();
  const b = { ...a, token: await secondSession(w.admin, a.id) };
  const [one, two, three] = [await drama(1), await drama(1), await drama(1)];
  await follow(a, "dramas", one.id);
  await follow(a, "dramas", two.id);
  await follow(a, "channels", three.channel);
  await Promise.all([out(one, 50), out(two, 40), out(three, 30)]);
  assert.deepEqual([await fresh(a), await fresh(b)], [3, 3]);
  const start = performance.now();
  assert.equal(await look(a, 0), 0);
  assert.equal(await fresh(b), 0);
  assert.ok(performance.now() - start < 60_000);
  assert.equal(await look(b, -45), 0, "the mark of a phone that was offline is older");
  assert.equal(await fresh(a), 0);
  const four = await drama(1);
  await follow(a, "dramas", four.id);
  await out(four, -0.01);
  await new Promise((done) => setTimeout(done, 700));
  assert.deepEqual([await fresh(a), await fresh(b)], [1, 1], "what came later is new again");
});

test("VD-810.06 the count is one of cards: what came out together is one, what a person did not follow yet is none", async () => {
  const a = await w.person();
  const [ten, twice, old] = [await drama(10), await drama(3), await drama(1)];
  await follow(a, "dramas", ten.id);
  await follow(a, "channels", ten.channel);
  await out(ten, ...Array.from({ length: 10 }, (_, i) => 100 + i));
  assert.equal(await fresh(a), 1, "ten together, followed as a drama and as a channel");
  await follow(a, "dramas", twice.id);
  await out(twice, 300, 200, 195);
  assert.equal(await fresh(a), 3);
  assert.equal(await look(a, -250), 2, "seen up to a moment between two of them");
  await follow(a, "dramas", old.id);
  await out(old, 60 * 24 * 40);
  assert.equal(await fresh(a), 2, "older than a month is no news");
  const late = await drama(1);
  await out(late, 10);
  await w.call(`PUT /api/v1/me/dramas/${late.id}/follow`, a, {});
  assert.equal(await fresh(a), 2, "it was out before the follow");
});

test("VD-810.06 nothing of a held drama, a hidden episode or a blocked creator is counted", async () => {
  const a = await w.person();
  const creator = await w.person();
  const [held, hidden, blocked] = [await drama(1), await drama(2), await w.drama(creator, 1)];
  for (const one of [held, hidden, blocked]) await follow(a, "dramas", one.id);
  await Promise.all([out(held, 5), out(hidden, 5, 90), out(blocked, 5)]);
  assert.equal(await fresh(a), 4);
  await w.admin.query("update app.dramas set held = true where id = $1", [held.id]);
  assert.equal(await fresh(a), 3);
  await w.admin.query("update app.episodes set state = 'hidden' where id = $1", [
    hidden.episodes[0],
  ]);
  assert.equal(await fresh(a), 2);
  await w.admin.query("insert into app.blocks (owner_id, account_id) values ($1, $2)", [
    a.id,
    creator.id,
  ]);
  assert.equal(await fresh(a), 1);
});

test("VD-810.06 only the person himself reads and moves his mark, and the inbox keeps its own", async () => {
  const [a, b] = [await w.person(), await w.person()];
  await look(a, 0);
  assert.equal(at((await w.call(`GET ${ROUTE}`, b)).body, "seen_at"), null);
  assert.equal(
    (await w.as(b, "select * from app.inbox_seen where account_id = $1", [a.id])).length,
    0,
  );
  const seen = await w.as(a, "select seen_at = '-infinity' as unread from app.inbox_seen");
  assert.equal(at(seen, 0, "unread"), true, "nothing in the inbox counts as read");
  await w.call("PUT /api/v1/me/inbox/seen", a);
  const both = await w.as(
    a,
    "select following_at is not null as kept, seen_at > '-infinity' as read from app.inbox_seen",
  );
  assert.deepEqual(both, [{ kept: true, read: true }]);
  for (const wrong of [{}, { seen_at: "today" }, { seen_at: new Date().toISOString(), more: 1 }])
    assert.equal((await w.call(`PUT ${ROUTE}`, a, wrong)).status, 400);
  for (const verb of ["GET", "PUT"]) assert.equal((await w.call(`${verb} ${ROUTE}`)).status, 401);
  await w.admin.query("update app.sessions set revoked_at = now() where account_id = $1", [a.id]);
  for (const verb of ["GET", "PUT"])
    assert.equal(
      at((await w.call(`${verb} ${ROUTE}`, a, verb === "PUT" ? {} : undefined)).body, "code"),
      "SESSION_EXPIRED",
    );
});
