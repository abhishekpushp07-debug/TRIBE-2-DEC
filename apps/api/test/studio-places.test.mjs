// VD-602.03 (plan 08): one set takes a hundred upload places in one call, four files travel at a time, and the limit of a day says when it ends.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { setTimeout as wait } from "node:timers/promises";
import * as testdb from "../../../db/testdb.mjs";
import { inWaves, plan, small, studio } from "../dist/test/studio.js";

const world = await studio("places", testdb);
after(() => world.close());

/** @typedef {Awaited<ReturnType<typeof world.person>>} Person */
/** The places of a hundred films, whose episodes one set has just made. @param {Person} who @param {string} drama @param {number} first */
async function hundred(who, drama, first) {
  const files = Array.from({ length: 100 }, (_, i) => ({ name: `ep${first + i}.mp4` }));
  const made = await world.call(who, `POST dramas/${drama}/set`, { body: { files } });
  assert.equal(made.status, 201, JSON.stringify(made.body));
  return made.body.files.map(({ episode_id }) => plan(small, { kind: "episode", episode_id }));
}
/** One of the hasty hands: takes the next file until none is left. @param {Person} who @param {string[]} ids @param {() => Promise<void>} look */
async function hand(who, ids, look) {
  for (let id = ids.pop(); id !== undefined; id = ids.pop()) {
    const ask = { body: { parts: [{ number: 1, checksum: `${"A".repeat(43)}=` }] } };
    const asked = await world.call(who, `POST uploads/${id}/parts`, ask);
    if (asked.status === 429) {
      ids.push(id);
      await wait(20);
      continue;
    }
    assert.equal(asked.status, 200);
    await look();
    await world.fill({ who, id }, small);
    assert.equal((await world.call(who, `POST uploads/${id}/finish`)).status, 200);
  }
}

test("VD-602.03 a set of 100 gets 100 places in one call, and never more than four files are open at the store", async () => {
  const who = await world.person();
  const { drama } = await world.drama(who);
  const ids = await world.start(who, drama, await hundred(who, drama, 2));
  assert.equal(new Set(ids).size, 100);
  /** @type {number[]} */
  const open = [];
  const look = async () => {
    open.push((await world.store.openUploads(`m/${drama}/`)).length);
  };
  // Twice as many hands as may work.
  await Promise.all(Array.from({ length: 8 }, () => hand(who, ids, look)));
  assert.equal(open.length, 100);
  assert.equal(Math.max(...open), 4);
  const { rows } = await world.admin.query(
    "select count(*)::int as n, count(distinct episode_id)::int as places from app.media_assets where owner_id = $1 and state = 'queued'",
    [who.id],
  );
  assert.deepEqual(rows, [{ n: 100, places: 100 }]);
});

/** The clock moves until the first of all these uploads is `seconds` short of a day old. @param {Person} who @param {number} seconds */
const until = (who, seconds) =>
  world.admin.query(
    `update app.media_assets set created_at = created_at - (o.first + interval '1 day' - now()) + make_interval(secs => $2)
     from (select min(created_at) as first from app.media_assets where owner_id = $1) o where owner_id = $1`,
    [who.id, seconds],
  );
/** One set after the other until the day is full, then what the next hears. @param {Person} who @param {number} sets */
async function fillDay(who, sets) {
  const { drama } = await world.drama(who);
  for (let set = 0; set < sets; set++) {
    const ids = await world.start(who, drama, await hundred(who, drama, 2 + 100 * set));
    await inWaves(ids, (id) => world.call(who, `DELETE uploads/${id}`));
  }
  const files = await hundred(who, drama, 2 + 100 * sets);
  return () => world.call(who, `POST dramas/${drama}/uploads`, { body: { files } });
}
/** @param {Person} who */
const firstLeaves = async (who) => {
  const { rows } = await world.admin.query(
    "select min(created_at) + interval '1 day' as at from app.media_assets where owner_id = $1",
    [who.id],
  );
  return rows[0]?.at.toISOString();
};

test("VD-602.03 a third set on the same day is a 429 that names the limit of 200 and the hour it opens again, and then it opens", async () => {
  const who = await world.person();
  const { drama } = await world.drama(who);
  await world.proven(who, drama);
  const third = await fillDay(who, 2);
  const refused = await third();
  const { code, day_max: most, opens_at: opens } = refused.body;
  assert.deepEqual([refused.status, code, most], [429, "UPLOAD_LIMIT", 200]);
  assert.equal(opens, await firstLeaves(who));
  await until(who, 5);
  assert.equal((await third()).status, 429, "five seconds too early");
  await until(who, 0);
  assert.equal((await third()).status, 201);
});

test("VD-602.03 a new creator's day holds 100, and a paused one is told until when", async () => {
  const who = await world.person();
  const second = await fillDay(who, 1);
  const { status, body } = await second();
  assert.deepEqual([status, body.code, body.day_max], [429, "UPLOAD_LIMIT", 100]);
  assert.equal(body.opens_at, await firstLeaves(who));
  await world.admin.query("update app.channels set held = true where owner_id = $1", [who.id]);
  const paused = await second();
  assert.deepEqual([paused.status, paused.body.code], [403, "CHANNEL_PAUSED"]);
});

test("VD-602.03 what the database refuses at the door is an answer and no fault: the rules come first", async () => {
  const who = await world.person();
  const { drama } = await world.drama(who);
  await world.admin.query(
    "insert into app.rule_editions (scope, edition, locale, body) values ('creator', 9, 'en', 'x'), ('creator', 9, 'hi', 'x')",
  );
  const files = [plan(small, { kind: "trailer" })];
  const asked = await world.call(who, `POST dramas/${drama}/uploads`, { body: { files } });
  assert.deepEqual([asked.status, asked.body.code], [409, "RULES_NOT_ACCEPTED"]);
});
