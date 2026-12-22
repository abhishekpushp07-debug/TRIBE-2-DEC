// VD-708.10: whose channel was ended still watches, but opens no second one with the same phone number; a won appeal gives
// the old one back as it was.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { appealed, known, noticeOf, seen, settled } from "../../../db/test/appeal-kit.ts";
import { edgeEnv } from "../../../db/test/edge-lab.ts";
import { lift } from "../../../db/test/removal-kit.ts";
import { Desk } from "../../../db/test/safety-acts.ts";
import { served } from "../../../db/test/safety-api.ts";
import { shift } from "../../../db/test/safety-worker.ts";

const world = await served("number", await edgeEnv("cloudfront"));
const { db, call } = world;
after(world.close);
/** @type {Desk} */
let desk;
before(async () => {
  desk = await Desk.open(world);
});

/** @typedef {import("../../../db/test/safety-kit.ts").Person} Person */
let n = 0;
/** @param {Person} who */
async function opens(who) {
  const { status, body } = await call(
    "POST /me/channel",
    { handle: `again_${++n}`, name: "Again" },
    who,
  );
  return status === 201 ? status : [status, body.code, body.notice];
}
/** A creator with a handle and a follower whose channel a senior has just ended. */
async function ended() {
  const made = await known(db);
  const [handle] = await db.admin("select handle from app.handles where channel_id = $1", [
    made.d.channel,
  ]);
  const page = `channels/${String(handle?.handle)}`;
  const whole = async () => [
    (await seen(world, page, 200)).body,
    (await call(`GET /public/counts?ids=${made.d.channel}`)).body.counts,
  ];
  const was = await whole();
  assert.equal((await (await desk.thrice(made.d))()).status, 200);
  assert.equal((await seen(world, page, 410)).status, 410);
  return { ...made, page, whole, was };
}
/** @param {Person} who @param {string} drama */
async function watches(who, drama) {
  const page = await call(`GET /public/dramas/${drama}`, null, who);
  assert.match(JSON.stringify(page.body.episodes), /"play":\{/u, "a free episode has its address");
  assert.equal((await call("GET /me/standing", null, who)).status, 200);
}

test("the same number opens no new channel and reads its notice; free episodes play; a won appeal brings all of it back", async () => {
  const { owner, page, whole, was } = await ended();
  const notice = await noticeOf(world, owner, "channel_ended");
  assert.deepEqual(await opens(owner), [409, "CHANNEL_ENDED", notice.id]);
  await watches(owner, (await known(db)).d.id);
  assert.equal(await opens(await db.person()), 201, "another number");
  await settled(world, await appealed(world, owner, "channel_ended"), { outcome: "overturned" });
  assert.equal((await seen(world, page, 200)).status, 200);
  assert.deepEqual((await opens(owner)).slice(0, 2), [409, "CHANNEL_EXISTS"]);
  // The removals that gave the strikes stay; the channel, its handle and its followers are what they were.
  const [now, counts] = await whole();
  const [before, had] = was;
  assert.deepEqual(
    [now?.id, now?.handle, now?.name, counts],
    [before?.id, before?.handle, before?.name, had],
  );
});

test("an account that was deleted leaves the number behind: a new one with it watches and opens no channel", async () => {
  const { d, owner } = await ended();
  const [had] = await db.admin("select phone_hash from app.accounts where id = $1", [owner.id]);
  await db.as(owner.id, "select app.delete_account(gen_random_uuid()::text)");
  await db.admin("update app.deletions set erase_at = now() where account_id = $1", [owner.id]);
  await shift(db, 1).round();
  const [now] = await db.admin("select phone_hash from app.accounts where id = $1", [owner.id]);
  assert.notDeepEqual(now?.phone_hash, had?.phone_hash, "the account itself is erased");
  const next = await db.person();
  await db.admin("update app.accounts set phone_hash = $2 where id = $1", [
    next.id,
    had?.phone_hash,
  ]);
  assert.deepEqual(
    await opens(next),
    [409, "CHANNEL_ENDED", null],
    "nobody reads another one's notice",
  );
  await watches(next, (await known(db)).d.id);
  const ending = "select id from app.restrictions where target_id = $1 and effect = 'removal'";
  const [row] = await db.admin(ending, [d.channel]);
  assert.equal((await lift(call, [await db.staff("senior"), row?.id])).status, 200);
  assert.equal(await opens(next), 201, "and with the ending its shadow is gone");
});
