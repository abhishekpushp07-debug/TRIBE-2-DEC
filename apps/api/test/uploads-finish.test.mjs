// VD-204 through the built API: a finish can come early, late, twice, five times at once or lose its answer.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import * as testdb from "../../../db/testdb.mjs";
import { film, send, small, studio } from "../dist/test/studio.js";

const world = await studio("upfinish", testdb);
after(() => world.close());

/** An upload with every part at the store, and its finish. */
async function filled() {
  const upload = await world.begin(small);
  await world.fill(upload, small);
  const { who, id } = upload;
  return { who, id, finish: () => world.call(who, `POST uploads/${id}/finish`) };
}

test("VD-204 an early finish names the missing parts and burns nothing", async () => {
  const upload = await world.begin(film);
  const { who, id } = upload;
  const finish = () => world.call(who, `POST uploads/${id}/finish`);
  await world.fill(upload, film, [1, 3]);
  const early = await finish();
  assert.deepEqual([early.status, early.body.code], [409, "UPLOAD_INCOMPLETE"]);
  assert.deepEqual(early.body.missing, [2]);
  await world.fill(upload, film, [2]);
  const done = await finish();
  assert.deepEqual([done.status, done.body.state], [200, "queued"]);
  assert.deepEqual(done.body.job, { step: "waiting", percent: 0 });
  const { object_key: key, jobs } = await world.row(id);
  assert.equal(jobs, 1);
  assert.equal((await world.store.head(key))?.bytes, film.length);
});

test("VD-204 a changed byte is refused, and the finish still knows the part is missing", async () => {
  const upload = await world.begin(small);
  assert.equal(await send(await world.first(upload), Buffer.from("One short film")), 400);
  const finish = await world.call(upload.who, `POST uploads/${upload.id}/finish`);
  assert.deepEqual([finish.status, finish.body.missing], [409, [1]]);
});

test("VD-204 finishing twice or five times at once makes one job", async () => {
  const { who, id, finish } = await filled();
  const all = await Promise.all([1, 2, 3, 4, 5].map(finish));
  all.push(await finish());
  assert.deepEqual(
    all.map((r) => [r.status, r.body.state]),
    all.map(() => [200, "queued"]),
  );
  assert.equal((await world.row(id)).jobs, 1);
  assert.equal((await world.call(who, `DELETE uploads/${id}`)).body.code, "MOVE_REFUSED");
  const parts = await world.call(who, `POST uploads/${id}/parts`, { body: { numbers: [1] } });
  assert.equal(parts.body.code, "UPLOAD_CLOSED");
});

test("VD-204 a lost answer from the store is settled by looking at the object", async () => {
  const { id, finish } = await filled();
  const found = world.door.lose((req) => req.method === "POST" && req.url?.includes(id) === true);
  const done = await finish();
  found();
  assert.deepEqual([done.status, done.body.state], [200, "queued"]);
  assert.equal((await world.row(id)).jobs, 1);
});

test("VD-204 a store that goes silent is a 503; the next finish finds the work done", async () => {
  const { who, id, finish } = await filled();
  const found = world.door.lose(
    (req) => /POST|HEAD/u.test(req.method ?? "") && req.url?.includes(id) === true,
  );
  const lost = await finish();
  found();
  assert.deepEqual([lost.status, lost.body.code], [503, "STORE_UNAVAILABLE"]);
  assert.equal((await world.row(id)).state, "uploading");
  assert.deepEqual((await world.call(who, `GET uploads/${id}`)).body.present, [1]);
  assert.equal((await finish()).body.state, "queued");
  assert.equal((await world.row(id)).jobs, 1);
});

test("VD-204 a finish after the deadline is closed", async () => {
  const { id, finish } = await filled();
  await world.admin.query("update app.media_assets set expires_at = now() where id = $1", [id]);
  const late = await finish();
  assert.deepEqual([late.status, late.body.code], [409, "UPLOAD_CLOSED"]);
  assert.equal((await world.row(id)).jobs, 0);
});

test("VD-205 cancel removes the parts at once and can be repeated", async () => {
  const { who, id, finish } = await filled();
  const { object_key: key, upload_id: upload } = await world.row(id);
  const gone = await Promise.all([1, 2].map(() => world.call(who, `DELETE uploads/${id}`)));
  assert.deepEqual(
    gone.map((r) => [r.status, r.body.state]),
    gone.map(() => [200, "expired"]),
  );
  assert.equal(await world.store.parts(key, upload), null);
  assert.equal((await finish()).body.code, "UPLOAD_CLOSED");
});

test("VD-205 a finish and a cancel at one moment leave a queued file or nothing, never half", async () => {
  const ends = await Promise.all(
    Array.from({ length: 8 }, async () => {
      const { who, id, finish } = await filled();
      await Promise.all([finish(), world.call(who, `DELETE uploads/${id}`)]);
      const { state, jobs, object_key: key } = await world.row(id);
      const file = (await world.store.head(key)) === null ? "no file" : "file";
      return `${state} ${jobs} ${file}`;
    }),
  );
  const good = ["queued 1 file", "expired 0 no file"];
  assert.deepEqual(
    ends.filter((end) => !good.includes(end)),
    [],
  );
});
