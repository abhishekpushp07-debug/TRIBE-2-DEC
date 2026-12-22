// VD-708.06: what was planned for the time of a pause never goes out by itself. Its creator learns of it at once and picks
// a new time after the end.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { noticesOf } from "./appeal-kit.ts";
import { Desk } from "./safety-acts.ts";
import { served } from "./safety-api.ts";
import { databaseClock, inIndia } from "./safety-clock.ts";
import { owned, rowsOf } from "./safety-kit.ts";
import { releaseDue } from "../../apps/worker/dist/src/release.js";

/** @type {import("./safety-clock.ts").DatabaseClock} */
let clock;
const world = await served("strikerelease", {}, async (lab) => {
  clock = await databaseClock(lab);
});
const { db, call } = world;
after(world.close);
/** @param {string} at A moment of March 2027 in India: "05 10:00" */
const march = (at) => inIndia(`2027-03-${at}`);
/** @param {string} at */
const stand = (at) => clock.stop(march(at));

/** @typedef {import("./safety-acts.ts").Creator} Creator */
/** A creator with six released episodes and two drafts, signed in for a month. @returns {Promise<Creator>} */
async function creator() {
  const made = await owned(db);
  const { d, owner } = made;
  await db.admin("update app.sessions set expires_at = now() + interval '40 days'");
  await db.admin(
    `with e as (insert into app.episodes (drama_id, owner_id, number) values ($1, $2, 7), ($1, $2, 8) returning id, drama_id, owner_id),
      m as (insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key, state, sha256, package, digest, manifest)
        select e.owner_id, e.drama_id, e.id, 'episode', 1, '{x}', 'm/' || e.id, 'ready', encode(sha256(e.id::text::bytea), 'hex'),
          replace(e.id::text, '-', ''), repeat('b', 64), '{}' from e returning id, episode_id)
     select from m`,
    [d.id, owner.id],
  );
  await db.admin(
    "update app.episodes e set media_id = m.id from app.media_assets m where m.episode_id = e.id and e.media_id is null",
  );
  return made;
}
/** @param {Creator} mine @param {number} number @param {string} at */
const plan = ({ d, owner }, number, at) =>
  call(
    `POST /dramas/${d.id}/episodes/schedule`,
    { from: number, to: number, release_at: march(at).toISOString() },
    owner,
  );
/** What the creator's own list says of an episode. @param {Creator} mine @param {number} number */
async function episode({ d, owner }, number) {
  const list = rowsOf((await call(`GET /dramas/${d.id}/episodes`, null, owner)).body.episodes);
  const found = list.find((e) => e.number === number);
  return [found?.state, found?.waiting];
}
/** @param {string} at */
async function round(at) {
  await stand(at);
  await db.admin("update app.sessions set expires_at = now() + interval '40 days'");
  return releaseDue(db.workers, "w-release");
}

test("a release planned for the evening of a strike is held; the creator reads it in the same minute and picks a time after the end", async () => {
  await stand("05 09:00");
  const [mine, other] = [await creator(), await creator()];
  const { d, owner } = mine;
  for (const who of [mine, other]) assert.equal((await plan(who, 7, "05 20:00")).status, 200);
  assert.equal((await plan(mine, 8, "12 09:58")).status, 200, "just before the pause ends");
  await stand("05 10:00");
  await (await Desk.open(world)).struck(d, ["hate", "privacy"]);
  const told = (await noticesOf(world, owner)).filter((n) => n.kind === "release_held");
  assert.deepEqual(
    told.map((n) => [n.targetKind, n.rule, Date.parse(String(n.until)), n.createdAt]),
    [["drama", "privacy", march("12 10:00").getTime(), march("05 10:00").toISOString()]],
  );
  assert.match(JSON.stringify(told[0]?.en), /until 12 March 2027.*new time/u);
  assert.deepEqual(await episode(mine, 7), ["scheduled", "CHANNEL_PAUSED"]);
  const early = await plan(mine, 7, "12 09:59");
  assert.deepEqual([early.status, early.body.code], [403, "CHANNEL_PAUSED"]);
  assert.equal(Date.parse(String(early.body.until)), march("12 10:00").getTime());

  assert.equal(await round("05 20:00"), 1, "the other creator's episode");
  assert.deepEqual(await episode(other, 7), ["published", null]);
  assert.deepEqual(await episode(mine, 7), ["scheduled", "CHANNEL_PAUSED"]);

  await stand("12 09:00");
  assert.equal((await plan(mine, 7, "12 12:00")).status, 200, "a new time after the end");
  assert.deepEqual(await episode(mine, 7), ["scheduled", null]);
  assert.equal(await round("12 10:01"), 0, "the pause is over and 09:58 is three minutes ago");
  assert.deepEqual(await episode(mine, 8), ["scheduled", "CHANNEL_PAUSED"]);
  assert.equal(await round("12 12:00"), 1);
  assert.deepEqual(await episode(mine, 7), ["published", null]);
  assert.equal((await plan(mine, 8, "12 13:00")).status, 200);
  assert.equal(await round("12 13:00"), 1, "and a new time for the other one");
});

test("a won appeal ends the pause, and what was planned after it goes out by itself again", async () => {
  await stand("20 10:00");
  const mine = await creator();
  assert.equal((await plan(mine, 7, "20 20:00")).status, 200);
  await (await Desk.open(world)).struck(mine.d, ["hate", "privacy"]);
  await db.admin("update app.strikes set voided_at = now() where account_id = $1", [mine.owner.id]);
  assert.deepEqual(await episode(mine, 7), ["scheduled", null]);
  assert.equal(await round("20 20:00"), 1);
});
