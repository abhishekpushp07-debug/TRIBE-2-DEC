// VD-412 (plan 07): the shelf the house picks: who may set it, what may stand on it, and when it is seen.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { after, before, test } from "node:test";
import { FeedApp } from "./feed-app.ts";
import { ask } from "./feed-member.ts";
import { force, listsOf, plant, times } from "./feed-world.ts";
import { startApi } from "../../apps/api/dist/test/harness.js";
import { buildFeed } from "../../apps/worker/dist/src/feed/build.js";

const app = await FeedApp.open("feed_picks", startApi, buildFeed);
after(() => app.close());
const ROUTE = "/api/v1/staff/picks/hi";
/** @type {string[]} */
let dramas;
/** @type {import("./drama.ts").Account} */
let editor;
before(async () => {
  dramas = await plant(
    app.s,
    times(60, (i) => ({ channel: app.channel(i), minutes: 10 + i })),
  );
  await app.build(0);
  editor = await staff("editor");
});
/** Somebody with a staff session of his own and one role, given by two admins. @param {string} role */
async function staff(role) {
  const [one, asked, gave] = [await app.s.account(), await app.s.account(), await app.s.account()];
  const token = randomBytes(32).toString("base64url");
  await app.s.seed(
    `with m as (insert into app.staff_members (account_id, name) values ($1::uuid, 't' || replace($1::text, '-', '')) returning account_id),
      r as (insert into app.staff_roles (account_id, role, days, asked_by, approved_by, starts_at, ends_at)
        select account_id, $2, 30, $3, $4, now(), now() + interval '30 days' from m)
     insert into app.staff_sessions (account_id, token_hash) select account_id, $5 from m`,
    [one.id, role, asked.id, gave.id, createHash("sha256").update(token).digest()],
  );
  return { id: one.id, token };
}
const at = (/** @type {number} */ seconds) => new Date(Date.now() + seconds * 1000).toISOString();
/** @param {number} revision @param {readonly string[]} ids @param {[number, number]} [span] */
const save = (revision, ids, [from, to] = [-60, 3600]) =>
  ask(app, `PUT ${ROUTE}`, {
    as: editor,
    match: revision,
    body: { picks: ids.map((drama_id) => ({ drama_id, starts_at: at(from), ends_at: at(to) })) },
  });
/** The cards of the house shelf, after the process's own copy has gone. */
async function shelf() {
  await new Promise((done) => setTimeout(done, 5200));
  const { body } = await ask(app, "GET /api/v1/public/home?language=hi");
  return body.shelves.find(({ kind }) => kind === "picks");
}
const drama = (/** @type {number} */ i) => dramas[i] ?? "";

test("VD-412.01 only an editor reads and sets the shelf", async () => {
  const [other, reviewer] = [await app.s.account(), await staff("reviewer")];
  const body = { picks: [] };
  for (const [as, status] of /** @type {const} */ ([
    [undefined, 401],
    [other, 404], // to somebody signed in to the app the page does not exist
    [reviewer, 403],
  ])) {
    assert.equal((await ask(app, `GET ${ROUTE}`, { as })).status, status);
    assert.equal((await ask(app, `PUT ${ROUTE}`, { as, match: 0, body })).status, status);
  }
  const forged =
    "insert into app.picks (language, place, drama_id, starts_at, ends_at) values ('hi', 1, $1, now(), now() + interval '1 day')";
  await assert.rejects(app.s.as(other, forged, [drama(1)]), { code: "42501" });
  const none = await ask(app, `GET ${ROUTE}`, { as: editor });
  assert.deepEqual([none.status, none.body.revision, none.body.picks], [200, 0, []]);
});

test("VD-412.02, VD-412.05 picks stand on home in their order, named in both languages, and leave at their end", async () => {
  const lists = await listsOf(app.s);
  assert.equal((await save(0, [drama(45), drama(40)])).status, 200);
  assert.deepEqual(
    await app.s.seed("select staff_id as id, reason from app.staff_log where act = 'picks.set'"),
    [{ id: editor.id, reason: "hi_1" }],
  );
  const shown = await shelf();
  assert.deepEqual(
    shown?.dramas.map((card) => card.id),
    [drama(45), drama(40)],
  );
  assert.deepEqual(shown.title, { en: "Picked by us", hi: "हमारी पसंद" });
  assert.equal(await app.build(20), 0, "a pick changes no list");
  assert.deepEqual(await listsOf(app.s), lists);
  assert.equal((await save(1, [drama(45)], [-60, 2])).status, 200);
  assert.equal(await shelf(), undefined);
  assert.equal((await save(2, [drama(45)], [600, 900])).status, 200);
  assert.equal(await shelf(), undefined, "it has not begun");
});

test("VD-412.03 a held, unrated, UA16 or foreign drama is refused with its reason; one held later goes and comes back", async () => {
  const planted = await plant(app.s, [
    { channel: app.channel(1), rating: "UA16" },
    { channel: app.channel(2), language: "ta" },
    { channel: app.channel(3) },
    { channel: app.channel(4) },
    { channel: app.channel(5) },
  ]);
  const [held = "", draft = "", unrated = ""] = planted.slice(2);
  await app.s.seed("update app.dramas set held = true where id = $1", [held]);
  await force(app.s, "update app.dramas set state = 'draft' where id = $1", [draft]);
  await app.s.seed("alter table app.dramas drop constraint dramas_details_check"); // so that an unrated one can stand there
  await force(app.s, "update app.dramas set rating = null where id = $1", [unrated]);
  const bad = await save(3, [drama(1), ...planted]);
  assert.equal(bad.status, 400);
  assert.deepEqual(bad.body.issues, [
    { path: "picks.1", code: "ua16" },
    { path: "picks.2", code: "language" },
    { path: "picks.3", code: "not_public" },
    { path: "picks.4", code: "not_public" },
    { path: "picks.5", code: "unrated" },
  ]);
  assert.equal((await save(3, [drama(50), drama(51)])).status, 200);
  await app.s.seed("update app.dramas set held = true where id = $1", [drama(50)]);
  assert.deepEqual(
    (await shelf())?.dramas.map((card) => card.id),
    [drama(51)],
  );
  await app.s.seed("update app.dramas set held = false where id = $1", [drama(50)]);
  assert.deepEqual((await shelf())?.dramas.length, 2);
  // Held over the end of its dates, and free again after them.
  assert.equal((await save(4, [drama(50)], [-60, 4])).status, 200);
  for (const held of [true, false]) {
    await app.s.seed("update app.dramas set held = $2 where id = $1", [drama(50), held]);
    assert.equal(await shelf(), undefined);
  }
});

test("VD-412.04 of two editors who save from one revision the second is told", async () => {
  const both = await Promise.all([save(5, [drama(30)]), save(5, [drama(31)])]);
  assert.deepEqual(both.map(({ status }) => status).toSorted(), [200, 412]);
  const winner = both[0].status === 200 ? drama(30) : drama(31);
  const now = await ask(app, `GET ${ROUTE}`, { as: editor });
  assert.equal(now.body.revision, 6);
  assert.deepEqual(
    now.body.picks.map((pick) => pick.drama_id),
    [winner],
  );
  assert.equal((await ask(app, `PUT ${ROUTE}`, { as: editor, body: { picks: [] } })).status, 428);
});
