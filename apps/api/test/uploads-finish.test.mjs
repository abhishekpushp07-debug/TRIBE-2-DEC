// VD-204 through the built API: a finish can come early, late, twice, ten times at once, lose its answer or meet a removal.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import * as testdb from "../../../db/testdb.mjs";
import { asked, cut, film, inWaves, send, small, studio } from "../dist/test/studio.js";

const world = await studio("upfinish", testdb);
after(() => world.close());

/** The doors of one upload. @param {{ who: import("../dist/test/studio.js").Person, id: string }} upload */
const doors = ({ who, id }) => ({
  finish: () => world.call(who, `POST uploads/${id}/finish`),
  cancel: () => world.call(who, `DELETE uploads/${id}`),
});
/** An upload with every part at the store. */
async function filled() {
  const upload = await world.begin(small);
  await world.fill(upload, small);
  return { ...upload, ...doors(upload) };
}

test("VD-204 an early finish names the missing parts and burns nothing", async () => {
  const upload = await world.begin(film);
  const { finish } = doors(upload);
  await world.fill(upload, film, [1, 3]);
  const early = await finish();
  assert.deepEqual([early.status, early.body.code], [409, "UPLOAD_INCOMPLETE"]);
  assert.deepEqual(early.body.missing, [2]);
  await world.fill(upload, film, [2]);
  const done = await finish();
  assert.deepEqual([done.status, done.body.state], [200, "queued"]);
  assert.deepEqual(done.body.job, { step: "waiting", percent: 0 });
  const { object_key: key, jobs } = await world.row(upload.id);
  assert.equal(jobs, 1);
  assert.equal((await world.store.head(key))?.bytes, film.length);
});

test("VD-204 a changed byte is refused, and the finish still knows the part is missing", async () => {
  const upload = await world.begin(small);
  assert.equal(await send(await world.first(upload, small), Buffer.from("One short film")), 400);
  const { status, body } = await doors(upload).finish();
  assert.deepEqual([status, body.missing], [409, [1]]);
});

test("VD-204 a part of another file is never joined: the finish asks for it again", async () => {
  const upload = await world.begin(film);
  await world.fill(upload, film);
  const other = Buffer.from(film);
  other[0] = 9;
  const [grant] = await world.grants(upload, other);
  assert.equal(grant?.number, 1, "the changed part is asked for, the same ones are not");
  const { finish } = doors(upload);
  assert.deepEqual((await finish()).body.missing, [1]);
  assert.equal(await send(grant, cut(other)[0] ?? other), 200);
  assert.equal((await finish()).body.state, "queued");
});

test("VD-204 ten finishes at once and one later make one job", async () => {
  const { who, id, finish, cancel } = await filled();
  const all = await Promise.all(Array.from({ length: 10 }, finish));
  all.push(await finish());
  for (const { status, body } of all) assert.deepEqual([status, body.state], [200, "queued"]);
  assert.equal((await world.row(id)).jobs, 1);
  assert.equal((await cancel()).body.code, "MOVE_REFUSED");
  const parts = [{ number: 1, checksum: "A".repeat(43) + "=" }];
  const more = await world.call(who, `POST uploads/${id}/parts`, { body: { parts } });
  assert.equal(more.body.code, "UPLOAD_CLOSED");
});

test("VD-204 a database error between the two writes of a finish leaves neither", async () => {
  const { id, finish } = await filled();
  await world.admin.query(
    `create function app.broken() returns trigger language plpgsql as $$ begin raise 'broken'; end $$;
     create trigger broken before insert on app.media_jobs for each row execute function app.broken()`,
  );
  const failed = await finish();
  await world.admin.query("drop function app.broken() cascade");
  assert.equal(failed.status, 500);
  const { state, jobs } = await world.row(id);
  assert.deepEqual([state, jobs], ["uploading", 0]);
  assert.equal((await finish()).body.state, "queued", "the joined file is found again");
});

test("VD-204 fifty finishes whose answer the store lost all end queued on the next call", async () => {
  const all = await world.crowd(50);
  const heal = world.door.lose((req) => /POST|HEAD/u.test(req.method ?? ""));
  const lost = await inWaves(all, (upload) => doors(upload).finish());
  heal();
  for (const { body } of lost) assert.equal(body.code, "STORE_UNAVAILABLE");
  const next = await inWaves(all, (upload) => doors(upload).finish());
  for (const { body } of next) assert.equal(body.state, "queued");
  const rows = await inWaves(all, ({ id }) => world.row(id));
  assert.ok(rows.every(({ jobs }) => jobs === 1));
});

test("VD-204 another object in the place of the file is never taken for it", async () => {
  const { id, finish } = await filled();
  const { object_key: key, upload_id: open } = await world.row(id);
  await world.store.abort(key, open);
  const wrong = Buffer.from("One short film");
  const other = await world.store.open(key, "video/mp4");
  const [named] = asked(wrong);
  assert.ok(named);
  const piece = { key, uploadId: other, bytes: wrong.length, ...named };
  assert.equal(await send(await world.store.signPart(piece), wrong), 200);
  await world.store.complete(key, other, (await world.store.parts(key, other)) ?? []);
  assert.equal((await finish()).body.code, "UPLOAD_CLOSED", "the same size, another content");
  assert.equal((await world.row(id)).jobs, 0);
});

test("VD-204 a finish after the end is 410, after a cancel 409, and makes no job", async () => {
  const [late, dropped] = [await filled(), await filled()];
  await world.admin.query("update app.media_assets set expires_at = now() where id = $1", [
    late.id,
  ]);
  const gone = await late.finish();
  assert.deepEqual([gone.status, gone.body.code], [410, "UPLOAD_EXPIRED"]);
  const { object_key: key, upload_id: open } = await world.row(dropped.id);
  const grant = await world.first(dropped, Buffer.from("Another film!!"));
  for (let i = 0; i < 3; i++) {
    const { status, body } = await dropped.cancel();
    assert.deepEqual([status, body.state], [200, "expired"]);
  }
  assert.equal(await world.store.parts(key, open), null, "the parts left the store at once");
  assert.equal(await send(grant, Buffer.from("Another film!!")), 404);
  const closed = await dropped.finish();
  assert.deepEqual([closed.status, closed.body.code], [409, "UPLOAD_CLOSED"]);
  for (const { id } of [late, dropped]) assert.equal((await world.row(id)).jobs, 0);
});

test("VD-204 a hundred races of finish and cancel leave a queued file or nothing, never half", async () => {
  const all = await world.crowd(100);
  await inWaves(all, (upload) => Promise.all([doors(upload).finish(), doors(upload).cancel()]));
  const ends = await inWaves(all, ({ id }) => world.end(id));
  const good = ["queued 1 file", "expired 0 no file"];
  assert.deepEqual(
    ends.filter((end) => !good.includes(end)),
    [],
  );
});

test("VD-204 a removed drama or episode or a suspended channel takes no more files", async () => {
  const cases = [
    "update app.dramas set state = 'removed' where id = $1",
    "update app.episodes set state = 'removed' where drama_id = $1",
    "update app.channels set state = 'suspended' where id = (select channel_id from app.dramas where id = $1)",
  ];
  for (const sql of cases) {
    const upload = await filled();
    await world.admin.query(sql, [upload.drama]);
    const refused = await upload.finish();
    assert.deepEqual([refused.status, refused.body.code], [403, "REMOVED_BY_PLATFORM"], sql);
    const { status } = await world.call(upload.who, `POST dramas/${upload.drama}/uploads`, {
      body: { files: [{ kind: "trailer", type: "video/mp4", bytes: 1 }] },
    });
    assert.equal(status, sql.includes("episodes") ? 201 : 403);
    const { state, jobs } = await world.row(upload.id);
    assert.deepEqual([state, jobs], ["uploading", 0]);
  }
});

test("VD-204 a phone that was signed out gets no address and finishes nothing, not even for five seconds", async () => {
  const upload = await filled();
  const reply = await fetch(`${world.api.url}/api/v1/auth/refresh`, {
    method: "POST",
    headers: { authorization: `Bearer ${upload.who.token}` },
  });
  const { accessToken: token } = await reply.json();
  const phone = { ...upload.who, token };
  assert.equal((await world.call(phone, `GET uploads/${upload.id}`)).status, 200);
  assert.equal((await world.call(upload.who, "POST me/session/end")).status, 200);
  const parts = await world.call(phone, `POST uploads/${upload.id}/parts`, {
    body: { parts: asked(small) },
  });
  assert.deepEqual([parts.status, parts.body.code], [401, "SESSION_EXPIRED"]);
  const finish = await world.call(phone, `POST uploads/${upload.id}/finish`);
  assert.deepEqual([finish.status, finish.body.code], [401, "SESSION_EXPIRED"]);
  assert.equal((await world.row(upload.id)).jobs, 0);
});
