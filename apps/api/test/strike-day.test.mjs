// VD-708.09: how many files somebody may start in a day follows from their record, out of one table. The one too many reads
// which record it is and when there is room again.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { front } from "../../../packages/store/dist/test/front.js";
import { Desk } from "../../../db/test/safety-acts.ts";
import { served } from "../../../db/test/safety-api.ts";
import { owned } from "../../../db/test/safety-kit.ts";

const door = await front();
const world = await served("strikeday", door.env);
const { db, call } = world;
after(async () => {
  await world.close();
  door.close();
});
const trailer = { kind: "trailer", type: "video/mp4", bytes: 9 };
/** @typedef {import("../../../db/test/safety-acts.ts").Creator} Creator */
/** @param {Creator} mine @param {number} n */
const start = ({ d, owner }, n) =>
  call(`POST /dramas/${d.id}/uploads`, { files: Array.from({ length: n }, () => trailer) }, owner);

/** Files of the last day, the first one 23 hours ago and one more each minute. @param {Creator} mine @param {number} n */
async function sent({ d, owner }, n) {
  await db.admin("delete from app.media_assets where owner_id = $1 and episode_id is null", [
    owner.id,
  ]);
  await db.admin(
    `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state, created_at)
     select $1, $2, 'trailer', 1, '{x}', 'm/' || gen_random_uuid(), 'expired', now() - interval '23 hours' + n * interval '1 minute'
       from generate_series(0, $3::int - 1) n`,
    [owner.id, d.id, n],
  );
}
/** Minutes from now. @param {unknown} time */
const ahead = (time) => Math.round((Date.parse(String(time)) - Date.now()) / 60_000);
/** The last one of the day goes, the next one reads why not. @param {Creator} mine @param {string} record @param {number} most */
async function holds(mine, record, most) {
  await sent(mine, most - 1);
  const standing = await call("GET /me/standing", null, mine.owner);
  assert.equal(standing.body.uploadsPerDay, most, record);
  assert.equal((await start(mine, 1)).status, 201, record);
  const over = await start(mine, 1);
  const { status, body } = over;
  assert.deepEqual(
    [status, body.code, body.day_max, body.standing],
    [429, "UPLOAD_LIMIT", most, record],
  );
  assert.equal(ahead(body.again_at), 60, "when the oldest is a day old");
  assert.equal(ahead((await start(mine, 3)).body.again_at), 62, "three need the room of three");
  assert.equal((await start(mine, 21)).body.again_at === null, most < 21, "never that many");
}

test("a new channel, thirty clean days, a strike and a strike that has ended: four numbers from the one table", async () => {
  const mine = await owned(db);
  const { d, owner } = mine;
  await db.admin("update app.media_assets set created_at = now() - interval '2 days'");
  const table = await db.admin(
    "select scope, most from app.velocity_rules where action = 'upload' and every = '1 day' order by most",
  );
  assert.deepEqual(table, [
    { scope: "strike", most: 20 },
    { scope: "after_strike", most: 100 },
    { scope: "new", most: 200 },
    { scope: "clean", most: 500 },
  ]);
  await holds(mine, "new", 200);
  const month = "update app.accounts set created_at = now() - interval '31 days' where id = $1";
  await db.admin(month, [owner.id]);
  await holds(mine, "clean", 500);
  await (await Desk.open(world)).struck(d, ["hate", "privacy"]);
  assert.deepEqual(
    [(await start(mine, 1)).status, (await start(mine, 1)).body.code],
    [403, "CHANNEL_PAUSED"],
  );
  /** @param {number} days */
  const pass = (days) =>
    db.admin(
      `update app.strikes set created_at = created_at - x.i, ends_at = ends_at - x.i, paused_until = paused_until - x.i
       from (select make_interval(days => $2) as i) x where account_id = $1`,
      [owner.id, days],
    );
  await pass(8);
  await holds(mine, "strike", 20);
  await pass(83);
  await holds(mine, "after_strike", 100);
  await pass(29);
  await holds(mine, "clean", 500);
});
