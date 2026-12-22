// VD-204 while the store joins the parts. On a real server they are gone at once and the file comes last, and a large file
// takes longer than one call may last. Until then nobody is told that the upload has ended.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, test } from "node:test";
import { setTimeout as pause } from "node:timers/promises";
import * as testdb from "../../../db/testdb.mjs";
import { asked, send, small, studio } from "../dist/test/studio.js";

const world = await studio("upjoin", testdb);
after(() => world.close());

const other = Buffer.from("two other film");
/** An upload with its one part at the store, and its doors. */
async function filled() {
  const upload = await world.begin(small);
  await world.fill(upload, small);
  const { who, id } = upload;
  const { object_key: key, upload_id: open } = await world.row(id);
  /** @param {string} line @param {object} [body] */
  const call = async (line, body) => {
    const reply = await world.call(who, line, body ? { body } : {});
    return { ...reply, said: `${reply.status} ${reply.body.code ?? reply.body.state}` };
  };
  return {
    id,
    key,
    open,
    finish: () => call(`POST uploads/${id}/finish`),
    read: () => call(`GET uploads/${id}`),
    cancel: () => call(`DELETE uploads/${id}`),
    /** @param {Buffer} file */
    ask: (file) => call(`POST uploads/${id}/parts`, { parts: asked(file) }),
  };
}
/** Moves the mark of the join. @param {string} id @param {string} age */
const mark = (id, age) =>
  world.admin.query("update app.media_assets set joining_at = now() - $2::interval where id = $1", [
    id,
    age,
  ]);

test("VD-204 six finishes, reads and a question for addresses during a join of 2 seconds all get their answer", async (t) => {
  const { id, finish, read, ask } = await filled();
  t.after(world.door.slowJoin(2000));
  const after = (/** @type {number} */ ms, /** @type {() => ReturnType<typeof read>} */ work) =>
    pause(ms).then(work);
  const finishes = Array.from({ length: 6 }, (_, i) => after(i * i * 40, finish));
  const reads = Array.from({ length: 7 }, (_, i) => after(150 + i * 250, read));
  const asks = [300, 1300].map((ms) => after(ms, () => ask(small)));
  assert.deepEqual(
    new Set((await Promise.all(finishes)).map(({ said }) => said)),
    new Set(["200 queued"]),
  );
  for (const { said, body } of await Promise.all(reads)) {
    if (said !== "200 queued") assert.deepEqual([said, body.present], ["200 uploading", [1]]);
  }
  for (const { status, body } of await Promise.all(asks)) {
    assert.deepEqual([status, body.parts], [200, []], "nobody is asked to send a part again");
  }
  assert.equal(await world.end(id), "queued 1 file");
});

test("VD-204 a join that outlasts one call is a 503 to repeat, never an end, and then the file is queued", async (t) => {
  const { id, finish, read, ask } = await filled();
  t.after(world.door.slowJoin(8500));
  const others = pause(300).then(() => Promise.all([read(), ask(small)]));
  const seen = [];
  do seen.push((await finish()).said);
  while (seen.at(-1) === "503 STORE_UNAVAILABLE" && seen.length < 8);
  for (const { said } of await others) assert.equal(said, "503 STORE_UNAVAILABLE");
  assert.equal(seen.pop(), "200 queued");
  assert.ok(seen.length > 1, "the first call and at least one repeat came too early");
  assert.deepEqual(new Set(seen), new Set(["503 STORE_UNAVAILABLE"]));
  assert.equal(await world.end(id), "queued 1 file");
});

test("VD-204 a join that left nothing is an end after two minutes, not before", async () => {
  const { id, key, open, finish, read } = await filled();
  await world.store.abort(key, open);
  await mark(id, "0 minutes");
  assert.equal((await finish()).said, "503 STORE_UNAVAILABLE");
  await mark(id, "3 minutes");
  assert.equal((await finish()).said, "409 UPLOAD_CLOSED");
  assert.equal((await read()).said, "409 UPLOAD_CLOSED");
});

test("VD-204 the row names the bytes that were joined, also when another file was named during the join", async (t) => {
  const { id, finish, ask } = await filled();
  t.after(world.door.slowJoin(1500));
  const done = finish();
  await pause(400);
  assert.equal((await ask(other)).said, "503 STORE_UNAVAILABLE");
  assert.equal((await done).said, "200 queued");
  const { rows } = await world.admin.query("select checksums from app.media_assets where id = $1", [
    id,
  ]);
  assert.deepEqual(rows[0].checksums, [asked(small)[0]?.checksum]);
});

test("VD-204 a cancel in the middle of a join leaves no file", async (t) => {
  const { id, finish, cancel } = await filled();
  t.after(world.door.slowJoin(1500));
  const done = finish();
  await pause(400);
  assert.equal((await cancel()).said, "200 expired");
  assert.equal((await done).said, "409 UPLOAD_CLOSED");
  assert.equal(await world.end(id), "expired 0 no file");
});

test("VD-204 a refused join is not taken for done because a file of the same size lies there", async () => {
  const { id, key, finish } = await filled();
  const checksum = createHash("sha256").update(other).digest("base64");
  const piece = { key, bytes: other.length, checksum, type: "video/mp4" };
  assert.equal(await send(await world.store.signPut(piece), other), 200);
  const heal = world.door.plant(
    (req) => req.method === "POST" && Boolean(req.url?.includes("uploadId=")),
    "<Error><Code>InternalError</Code></Error>",
  );
  assert.equal((await finish()).said, "503 STORE_UNAVAILABLE");
  assert.equal((await world.row(id)).jobs, 0);
  heal();
  assert.equal((await finish()).said, "200 queued");
  assert.notEqual((await world.store.head(key))?.checksum, checksum);
});
