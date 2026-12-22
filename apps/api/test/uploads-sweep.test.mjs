// VD-205: dead uploads leave the store and the count, by many API processes at once, each upload by one of them.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import pg from "pg";
import * as testdb from "../../../db/testdb.mjs";
import { plan, send, small, studio } from "../dist/test/studio.js";
import { DEAD, count, program, sweep } from "../dist/test/sweeper.js";

const world = await studio("upsweep", testdb);
after(() => world.close());

/** How many rows one statement gives the API's own login, without an account. @param {string} sql @param {unknown[]} [args] */
async function asApi(sql, args) {
  const c = new pg.Client({ connectionString: world.db.urls.app_user });
  await c.connect();
  const { rowCount } = await c.query(sql, args);
  await c.end();
  return rowCount;
}
test("VD-205 150 dead uploads are removed once each by three processes; a live one stays", async () => {
  const [dead, live] = [await world.begin(small), await world.begin(small)];
  await world.fill(dead, small);
  await world.admin.query(DEAD, [[dead.id]]);
  // The other 149 died between the row and the store's answer; one of them had opened its upload.
  await world.admin.query(
    `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, expires_at)
       select $1, $2::uuid, 'trailer', 1, '{x}', 'm/' || $2::uuid || '/dead-' || lpad(n::text, 3, '0'),
         now() - interval '1 day' from generate_series(1, 149) n`,
    [dead.who.id, dead.drama],
  );
  const orphan = `m/${dead.drama}/dead-001`;
  const unwritten = await world.store.open(orphan, "video/mp4");
  const logs = await sweep(world, 3, 150);
  const { object_key: key, upload_id: upload } = await world.row(dead.id);
  assert.equal(await world.store.parts(key, upload), null);
  assert.equal(await world.store.parts(orphan, unwritten), null, "never written down, still found");
  assert.equal(await count(world, "state = 'expired'"), 150);
  assert.deepEqual((await world.call(live.who, `GET uploads/${live.id}`)).body.present, []);
  const removed = world.door.calls.filter((c) => c.startsWith("DELETE") && !c.includes("uploadId"));
  assert.equal(removed.length, 150);
  assert.equal(new Set(removed).size, 150, "no upload was taken by two processes");
  assert.doesNotMatch(logs, /X-Amz|localtest|uploadId|m\/[0-9a-f]/iu);
});

test("VD-205 an upload is not cleared while an address for it can still work", async () => {
  const who = await world.person();
  const { drama } = await world.drama(who);
  const body = plan(small, { kind: "cover", type: "image/png" });
  const [id] = await world.start(who, drama, [body]);
  const grant = await world.first({ who, id }, small);
  assert.equal((await world.call(who, `DELETE uploads/${id}`)).status, 200);
  assert.equal(await send(grant, small), 200, "the address outlives the cancel");
  const age = "update app.media_assets set updated_at = now() - $2::interval where id = $1";
  // The last address may be signed some seconds after the end, so the wait is twice the life of an address.
  await world.admin.query(age, [id, "29 minutes"]);
  const { id: open } = await world.begin(small);
  await world.admin.query(
    "update app.media_assets set expires_at = now() - interval '29 minutes' where id = $1",
    [open],
  );
  assert.equal(await asApi("select from app.claim_dead_uploads()"), 0);
  await world.admin.query(age, [id, "31 minutes"]);
  await sweep(world, 1, 1);
  assert.equal(await world.store.head(`m/${drama}/${id}`), null, "the late file is gone");
});

test("VD-205 a store that is down during the sweep leaves the upload to a later round", async () => {
  const { id } = await world.begin(small);
  await world.admin.query(DEAD, [[id]]);
  const found = world.door.lose((req) => req.method === "DELETE");
  const api = await program(world);
  for (let i = 0; i < 100 && !api.logs.some((l) => l.includes("maintenance_failed")); i++) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  await api.stop();
  found();
  assert.equal(await count(world, "state = 'expired' and cleared_at is null", [id]), 1);
  const later =
    "update app.media_assets set updated_at = now() - interval '31 minutes' where id = $1";
  await world.admin.query(later, [id]);
  await sweep(world, 1, 1);
});

test("VD-205 the sweep serves the API alone and leaves a live upload alone", async () => {
  const worker = new pg.Client({ connectionString: world.db.urls.app_worker });
  await worker.connect();
  await assert.rejects(worker.query("select from app.claim_dead_uploads()"), { code: "42501" });
  await worker.end();
  const { id } = await world.begin(small);
  await asApi("select app.uploads_cleared($1)", [[id]]);
  assert.equal(await count(world, "state = 'uploading' and cleared_at is null", [id]), 1);
});
