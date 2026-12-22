// VD-714.07: a channel that a false report hid answers at once and comes back whole.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import { served } from "../../../db/test/safety-api.ts";
import { owned, rowsOf } from "../../../db/test/safety-kit.ts";

const { db, call, close } = await served("falserep");
after(close);

const FOLLOW =
  "insert into app.marks (account_id, kind, target_id, alerts) values ($1, 'follow', $2, 'some')";
const GRANT =
  "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'promo', gen_random_uuid()::text)";
const COMMENT = `insert into app.comments (id, episode_id, drama_id, owner_id, account_id, body, plain, state)
  select gen_random_uuid(), e.id, e.drama_id, e.owner_id, $1, 'good', 'good', 'shown' from app.episodes e where e.id = $2`;
const COUNTS = `select
  (select count(*)::int from app.marks where target_id = $1 and kind = 'follow') as followers,
  (select count(*)::int from app.dramas where channel_id = $1 and state = 'published' and not held) as dramas,
  (select count(*)::int from app.comments c join app.dramas d on d.id = c.drama_id where d.channel_id = $1 and c.state = 'shown') as comments,
  (select count(*)::int from app.grants g join app.dramas d on d.id = g.drama_id where d.channel_id = $1 and g.revoked_at is null) as grants`;

/** A channel with three followers who also hold a grant and wrote a comment. */
async function loved() {
  const { d, owner } = await owned(db);
  const handle = `c${d.channel.replaceAll("-", "").slice(-12)}`;
  await db.admin("insert into app.handles (handle, channel_id) values ($1, $2)", [
    handle,
    d.channel,
  ]);
  for (const fan of await Promise.all([1, 2, 3].map(() => db.person()))) {
    await db.as(fan.id, FOLLOW, [fan.id, d.channel]);
    await db.admin(GRANT, [fan.id, d.id]);
    await db.admin(COMMENT, [fan.id, d.episodes[0]]);
  }
  return { channel: d.channel, owner, handle };
}
/** The notices of its owner as "kind appeal", the newest first. @param {import("../../../db/test/safety-kit.ts").Person} owner */
const heard = async (owner) => rowsOf((await call("GET /me/notices", null, owner)).body.items);
/** The staff's one answer: nothing is wrong. @param {import("../../../db/test/safety-kit.ts").Person} staff @param {{ id?: unknown, version?: unknown }} c */
async function clear(staff, { id, version }) {
  const at = `POST /staff/cases/${String(id)}`;
  assert.equal((await call(`${at}/claim`, { version }, staff)).status, 200);
  const end = { version: Number(version) + 1, decision: "no_breach" };
  assert.equal((await call(`${at}/decide`, end, staff)).status, 200);
}

test("VD-714.07 a channel hidden by a false report is told, answers at once and comes back whole without a strike", async () => {
  const { channel, owner, handle } = await loved();
  const page = async () => (await call(`GET /public/channels/${handle}`)).status;
  const before = await db.admin(COUNTS, [channel]);
  assert.deepEqual(before, [{ followers: 3, dramas: 1, comments: 3, grants: 3 }]);
  const c = await db.report(channel, "impersonation", { kind: "channel" });
  assert.equal((await db.admin(COUNTS, [channel]))[0]?.dramas, 0, "hidden with all it shows");
  const [held] = await heard(owner);
  assert.deepEqual([held?.kind, held?.appeal], ["held", "possible"]);
  const answer = `POST /me/notices/${String(held?.id)}/appeal`;
  const sent = [];
  for (const who of [undefined, await db.person(), owner, owner])
    sent.push((await call(answer, { text: "marker-this-is-my-face" }, who)).status);
  assert.deepEqual(sent, [401, 404, 201, 409]);
  const staff = await db.staff("reviewer");
  const [mine] = rowsOf((await call(`GET /staff/cases/${String(c.id)}`, null, staff)).body.appeals);
  assert.equal(mine?.text, "marker-this-is-my-face");
  const alone = `POST /staff/appeals/${String(mine.id)}/decide`;
  assert.equal((await call(alone, { outcome: "overturned" }, staff)).status, 409);
  assert.deepEqual((await call("GET /staff/appeals", null, staff)).body.items, []);
  await clear(staff, c);
  for (let i = 0; (await page()) !== 200; i++) {
    assert.ok(i < 100, "back within five minutes");
    await pause(1000);
  }
  assert.deepEqual(await db.admin(COUNTS, [channel]), before);
  const ends = (await heard(owner)).map((n) => `${String(n.kind)} ${String(n.appeal)}`);
  assert.deepEqual(ends, ["lifted overturned", "held overturned"]);
  assert.deepEqual((await call("GET /me/standing", null, owner)).body.strikes, []);
});
