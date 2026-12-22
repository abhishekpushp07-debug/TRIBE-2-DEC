// VD-109.05 (plan 07): a deleted draft. Its rows go at once and give the places back; the real worker ends its open upload and
// clears its files, and does so a second time, because an address signed before the deletion works for a quarter of an hour.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import * as testdb from "../../../db/testdb.mjs";
import { caller } from "../../../db/test/drama-api.ts";
import { startWorker, until } from "../../../db/test/outbox-kit.ts";
import { cut, film, plan, send, small, studio } from "../dist/test/studio.js";

const world = await studio("gone", testdb);
after(() => world.close());
const call = caller(world.api.url);
/** @typedef {import("../dist/test/studio.js").Person} Person */

/** How many files and open uploads a drama has at the store. @param {string} drama */
async function stored(drama) {
  const places = ["m", "p", "c"].map((place) => world.store.list(`${place}/${drama}/`));
  const open = await world.store.openUploads(`m/${drama}/`);
  return { files: (await Promise.all(places)).flat().length, open: open.length };
}
const KINDS = /** @type {const} */ (["episode", "trailer", "cover"]);
/** What a file of this kind is called when it starts. @param {(typeof KINDS)[number]} kind @param {string} episode */
function named(kind, episode) {
  if (kind === "episode") return plan(small, { kind, episode_id: episode });
  return plan(small, kind === "cover" ? { kind, type: "image/png" } : { kind });
}
/** Passed, and packed under a name of its own. @param {string} drama @param {string} id @param {string} place */
async function converted(drama, id, place) {
  const name = crypto.randomUUID().replaceAll("-", "");
  await world.admin.query(
    `insert into app.safety_verdicts (asset_id, sha256, verdict, judge, policy, worst)
       values ('${id}', repeat('a', 64), 'pass', 'test', 'p1', 0);
     update app.media_assets set state = 'ready', sha256 = repeat('a', 64), duration_ms = 90000, package = '${name}',
       digest = repeat('b', 64), manifest = '{"v":1}' where id = '${id}'`,
  );
  for (const file of ["master.m3u8", "360/000.m4s", "card.jpg"])
    await world.store.put(`${place}/${drama}/${name}/${file}`, import.meta.filename, "video/mp4");
}
/** A draft with a ready file of each kind and one job, and the address that its cover was sent to. @param {Person} who */
async function working(who) {
  const { drama, episode } = await world.drama(who);
  const files = KINDS.map((kind) => named(kind, episode));
  const ids = await world.start(who, drama, files);
  const picture = await world.first({ who, id: ids[2] ?? "" }, small);
  for (const [i, id] of ids.entries()) {
    await world.fill({ who, id }, small);
    assert.equal((await world.call(who, `POST uploads/${id}/finish`)).status, 200);
    await converted(drama, id, KINDS[i] === "cover" ? "c" : "p");
  }
  await world.admin.query("delete from app.media_jobs where asset_id = any ($1)", [ids.slice(1)]);
  return { drama, picture };
}
/** Another drama, out, of an old hand with a clean record, who may send 500 files a day: all but four went into it. @param {Person} who */
async function busy(who) {
  const { drama } = await world.drama(who);
  await world.admin.query(
    `with a as (update app.accounts set created_at = now() - interval '31 days' where id = $1),
       d as (update app.dramas set genres = '{family}', rating = 'U', ai_made = false, state = 'published' where id = $2)
     insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state)
       select $1, $2, 'trailer', 1, '{x}', 'x/' || n, 'expired' from generate_series(1, 496) n`,
    [who.id, drama],
  );
  return drama;
}
/** Rows of the draft in all four tables. @param {string} drama @param {Person} who */
async function rows(drama, who) {
  const { rows: found } = await world.admin.query(
    `select (select count(*) from app.dramas where id = $1) + (select count(*) from app.episodes where drama_id = $1)
       + (select count(*) from app.media_assets where drama_id = $1) + (select count(*) from app.media_jobs where owner_id = $2) as n`,
    [drama, who.id],
  );
  return Number(found[0]?.n);
}

test("VD-109.05 a draft with a running upload, three ready files and a job leaves no row, and its four places are free once", async () => {
  const who = await world.person();
  const { drama } = await working(who);
  const [running] = await world.start(who, drama, [plan(film, { kind: "trailer" })]);
  const other = await busy(who);
  const one = { files: [plan(small, { kind: "trailer" })] };
  const start = async () =>
    (await world.call(who, `POST dramas/${other}/uploads`, { body: one })).status;
  assert.equal(await start(), 429, "the day is full");
  assert.equal(await rows(drama, who), 1 + 1 + 4 + 1);
  const gone = await call(`DELETE /api/v1/dramas/${drama}`, { as: who, match: 1 });
  assert.deepEqual([gone.status, gone.text], [200, '{"deleted":true}']);
  assert.equal(await rows(drama, who), 0);
  assert.equal((await world.call(who, `GET uploads/${running}`)).status, 404);
  const again = [];
  for (let n = 0; n < 5; n += 1) again.push(await start());
  assert.deepEqual(again, [201, 201, 201, 201, 429], "four places came back, and not a fifth");
});

test("VD-109.05 the worker ends the upload and clears the files, and once more when no old address works", async (t) => {
  const who = await world.person();
  const { drama, picture } = await working(who);
  const kept = await working(await world.person());
  const [id] = await world.start(who, drama, [plan(film, { kind: "trailer" })]);
  await world.fill({ who, id }, film, [1]);
  const [next] = await world.grants({ who, id }, film, [2]);
  assert.deepEqual(await stored(drama), { files: 12, open: 1 });
  assert.equal((await call(`DELETE /api/v1/dramas/${drama}`, { as: who, match: 1 })).status, 200);
  startWorker(t, world.db.urls.app_worker, world.door.env);
  const empty = async () => {
    const { files, open } = await stored(drama);
    return files + open === 0;
  };
  assert.ok(await until(empty, 10_000), JSON.stringify(await stored(drama)));
  const second = cut(film)[1];
  assert.ok(next && second);
  assert.equal(await send(next, second), 404, "the open upload has ended");
  assert.equal(await send(picture, small), 200, "this address still takes a file");
  assert.equal(await empty(), false);
  const waiting = "where topic = 'drama.deleted' and state = 'queued' and subject_id = $1";
  const round = await world.admin.query(
    `update app.outbox_events set run_after = now() ${waiting} and run_after > now() + interval '15 minutes'`,
    [drama],
  );
  assert.equal(round.rowCount, 1, "the second round comes when no address works any more");
  assert.ok(await until(empty, 10_000), "the late file is gone too");
  assert.deepEqual(await stored(kept.drama), { files: 12, open: 0 }, "another draft keeps its own");
});
