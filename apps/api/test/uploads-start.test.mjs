// VD-202 and VD-203 through the built API: who may start, how much, and what the signed addresses allow.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import * as testdb from "../../../db/testdb.mjs";
import { PART, asked, film, plan, small, studio } from "../dist/test/studio.js";

const world = await studio("upstart", testdb);
after(() => world.close());

const MIB = 1024 ** 2;
const trailer = plan(small, { kind: "trailer" });
const cover = { kind: "cover", type: "image/png" };
/** How many uploads one account ever made. @param {string} owner */
const madeBy = async (owner) =>
  (await world.admin.query("select from app.media_assets where owner_id = $1", [owner])).rowCount;
/** A creator with a drama, and a start of these files. */
async function creator() {
  const who = await world.person();
  const { drama, episode } = await world.drama(who);
  /** @param {object[]} files @param {string} [key] */
  const start = (files, key = randomUUID()) =>
    world.call(who, `POST dramas/${drama}/uploads`, { body: { files }, key });
  return { who, drama, episode, start };
}

test("VD-202 the owner starts an upload and learns how to cut the file", async () => {
  const { who, drama, episode, id } = await world.begin(film);
  const { body } = await world.call(who, `GET uploads/${id}`);
  const expected = {
    id,
    drama_id: drama,
    episode_id: episode,
    kind: "episode",
    type: "video/mp4",
    state: "uploading",
    bytes: film.length,
    part_bytes: PART,
    parts_total: 3,
    present: [],
    expires_at: body.expires_at,
  };
  assert.deepEqual(body, expected);
  const days = (Date.parse(body.expires_at) - Date.now()) / 86_400_000;
  assert.ok(days > 6.99 && days < 7.01, `${days} days`);
  assert.equal((await world.row(id)).object_key, `m/${drama}/${id}`);
});

test("VD-122.05 an upload also starts in the 24 hours after a forgotten PIN", async () => {
  const { who, start } = await creator();
  await world.admin.query("update app.accounts set pin_reset_at = now() where id = $1", [who.id]);
  assert.equal((await start([trailer])).status, 201);
});

test("VD-202 twenty starts at once with one key make one upload, here and at the store", async () => {
  const { who, start } = await creator();
  const key = randomUUID();
  const all = await Promise.all(Array.from({ length: 20 }, () => start([trailer], key)));
  for (const { status } of all) assert.equal(status, 201);
  const [id, ...others] = new Set(all.map((r) => r.body.uploads[0]?.id));
  assert.ok(id !== undefined && others.length === 0);
  assert.equal(await madeBy(who.id), 1);
  const { object_key: at } = await world.row(id);
  const calls = () => world.door.calls.filter((call) => call.includes(at));
  assert.deepEqual(calls(), [], "nothing opens at the store before the first part");
  // Two phones ask for the first address at one moment.
  await Promise.all([1, 2, 3].map(() => world.grants({ who, id }, small)));
  const { upload_id: kept } = await world.row(id);
  const open = await world.store.openUploads(at);
  assert.deepEqual(
    open.map((upload) => upload.uploadId),
    [kept],
  );
  const other = await start([plan(film, { kind: "trailer" })], key);
  assert.deepEqual([other.status, other.body.code], [409, "IDEMPOTENCY_CONFLICT"]);
});

test("VD-202 a hundred files start in one call, in their order, or not at all", async () => {
  const { who, episode, start } = await creator();
  const third = plan(small, { kind: "episode", episode_id: episode });
  const files = Array.from({ length: 100 }, (_, i) =>
    i === 41 ? third : { ...trailer, bytes: i + 1 },
  );
  const { body } = await start(files);
  /** @type {import("pg").QueryResult<{ bytes: number }>} */
  const { rows } = await world.admin.query(
    "select bytes::int from app.media_assets where owner_id = $1 order by id",
    [who.id],
  );
  assert.equal(body.uploads.length, 100);
  assert.equal(new Set(body.uploads.map((upload) => upload.id)).size, 100);
  assert.deepEqual(
    body.uploads.map((upload) => upload.kind),
    files.map((_, i) => (i === 41 ? "episode" : "trailer")),
  );
  assert.deepEqual(
    rows.map((row) => row.bytes),
    files.map((_, i) => (i === 41 ? small.length : i + 1)),
  );
  const next = await creator();
  const wrong = { ...trailer, kind: "episode", episode_id: randomUUID() };
  assert.equal((await next.start([trailer, wrong])).status, 404);
  assert.equal(await madeBy(next.who.id), 0);
});

test("VD-202 a wrong kind, type, size or target is refused before anything is made", async () => {
  const { who, episode, start } = await creator();
  const elsewhere = await world.drama(who);
  const bad = [
    { ...trailer, type: "image/png" },
    { ...trailer, type: "video/avi" },
    { ...trailer, bytes: 0 },
    { ...trailer, episode_id: episode },
    { ...trailer, kind: "episode" },
    { ...trailer, owner_id: who.id },
    { ...cover, bytes: 9, type: "video/mp4" },
    { ...cover, bytes: 9, type: "image/svg+xml" },
  ];
  const calls = world.door.calls.length;
  const answers = await Promise.all([[], ...bad.map((file) => [file])].map((f) => start(f)));
  for (const { body } of answers) assert.equal(body.code, "VALIDATION_FAILED");
  const wrong = { ...trailer, kind: "episode", episode_id: elsewhere.episode };
  assert.equal((await start([wrong])).status, 404, "an episode of another drama");
  assert.equal((await start([trailer], "short")).body.code, "IDEMPOTENCY_KEY_REQUIRED");
  assert.equal(await madeBy(who.id), 0);

  const limits = [
    { file: trailer, most: 4096 * MIB },
    { file: cover, most: 20 * MIB },
  ];
  for (const { file, most } of limits) {
    const over = await start([trailer, { ...file, bytes: most + 1 }]);
    assert.deepEqual([over.status, over.body.code], [413, "UPLOAD_TOO_LARGE"]);
    assert.equal(over.body.max_bytes, most);
    assert.equal((await start([{ ...file, bytes: most }])).status, 201);
  }
  assert.equal(await madeBy(who.id), 2);
  assert.equal(world.door.calls.length, calls, "the store heard nothing of all this");
});

test("VD-202 a hundred unfinished uploads, also in a race; a passed deadline gives the place back", async () => {
  const { start } = await creator();
  const { body } = await start(Array.from({ length: 99 }, () => trailer));
  const race = await Promise.all(Array.from({ length: 20 }, () => start([trailer])));
  assert.equal(race.filter((r) => r.status === 201).length, 1);
  assert.equal(race.filter((r) => r.body.code === "UPLOAD_LIMIT").length, 19);
  const late = "update app.media_assets set expires_at = now() where id = $1";
  await world.admin.query(late, [body.uploads[0]?.id]);
  assert.equal((await start([trailer, trailer])).status, 429, "one place, two files");
  assert.equal((await start([trailer])).status, 201);
  assert.equal((await start([trailer])).status, 429);
});

test("VD-202 two hundred uploads a day, whatever became of them", async () => {
  const { who, drama, start } = await creator();
  await world.admin.query(
    `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state)
       select $1, $2::uuid, 'trailer', 1, '{x}', 'test/' || $2::uuid || '/' || n, 'expired'
       from generate_series(1, 199) n`,
    [who.id, drama],
  );
  assert.equal((await start([trailer, trailer])).body.code, "UPLOAD_LIMIT");
  assert.equal((await start([trailer])).status, 201);
  assert.equal((await start([trailer])).body.code, "UPLOAD_LIMIT");
  const yesterday = "update app.media_assets set created_at = now() - interval '25 hours'";
  await world.admin.query(`${yesterday} where owner_id = $1`, [who.id]);
  assert.equal((await start([trailer])).status, 201);
});

test("VD-708.09 the start asks the creator's record: a strike leaves 20 a day, a pause none, each with its reason and its time", async () => {
  const { who, drama, start } = await creator();
  const strike = `insert into app.strikes (account_id, about, rule, day, level, by_id, ends_at, paused_until)
    values ($1, $2, 'spam', current_date, 'strike', $1, now() + interval '90 days', now() + interval '7 days')`;
  await world.admin.query(strike, [who.id, drama]);
  const paused = await start([trailer]);
  assert.deepEqual([paused.status, paused.body.code], [403, "CHANNEL_PAUSED"]);
  const days = (Date.parse(paused.body.until ?? "") - Date.now()) / 86_400_000;
  assert.ok(days > 6.9 && days <= 7, String(days));
  await world.admin.query("update app.strikes set paused_until = now() where account_id = $1", [
    who.id,
  ]);
  assert.equal((await start(Array.from({ length: 20 }, () => trailer))).status, 201);
  const over = await start([trailer]);
  assert.deepEqual([over.status, over.body.code, over.body.day_max], [429, "UPLOAD_LIMIT", 20]);
  const hours = (Date.parse(over.body.again_at ?? "") - Date.now()) / 3_600_000;
  assert.ok(hours > 23.9 && hours <= 24, String(hours));
});

test("VD-202 four uploads travel at once; a finished or a quiet one makes room", async () => {
  const { who, drama } = await creator();
  const ids = await world.start(
    who,
    drama,
    Array.from({ length: 6 }, () => trailer),
  );
  /** @param {string | undefined} id */
  const ask = (id) =>
    world.call(who, `POST uploads/${id ?? ""}/parts`, { body: { parts: asked(small) } });
  const race = await Promise.all(ids.map(ask));
  const going = ids.filter((_, i) => race[i]?.status === 200);
  const waiting = ids.filter((_, i) => race[i]?.body.code === "UPLOAD_LIMIT");
  assert.deepEqual([going.length, waiting.length], [4, 2]);
  assert.equal((await ask(going[0])).status, 200, "one that travels may ask again");
  const { 0: done = "" } = going;
  await world.fill({ who, id: done }, small);
  assert.equal((await world.call(who, `POST uploads/${done}/finish`)).status, 200);
  assert.equal((await ask(waiting[0])).status, 200);
  assert.equal((await ask(waiting[1])).status, 429);
  const quiet =
    "update app.media_assets set granted_at = now() - interval '16 minutes' where id = $1";
  await world.admin.query(quiet, [going[1]]);
  assert.equal((await ask(waiting[1])).status, 200);
});
