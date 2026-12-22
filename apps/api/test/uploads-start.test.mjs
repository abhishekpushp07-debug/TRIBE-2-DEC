// VD-202 and VD-203 through the built API: who may start, how much, and what the signed addresses allow.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import * as testdb from "../../../db/testdb.mjs";
import { PART, film, plan, send, small, studio } from "../dist/test/studio.js";

const world = await studio("upstart", testdb);
after(() => world.close());

const trailer = plan(small, { kind: "trailer" });
/** How many uploads one account ever made. @param {string} owner */
const madeBy = async (owner) =>
  (await world.admin.query("select from app.media_assets where owner_id = $1", [owner])).rowCount;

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
    expires_at: "",
  };
  assert.deepEqual({ ...body, expires_at: "" }, expected);
  assert.equal((await world.row(id)).object_key, `m/${drama}/${id}`);
});

test("VD-202 two starts with one key make one upload, here and at the store", async () => {
  const who = await world.person();
  const { drama } = await world.drama(who);
  const line = `POST dramas/${drama}/uploads`;
  const sent = { body: trailer, key: randomUUID() };
  const both = await Promise.all([1, 2].map(() => world.call(who, line, sent)));
  const all = [...both, await world.call(who, line, sent)];
  assert.deepEqual(
    all.map((r) => r.status),
    [201, 201, 201],
  );
  const ids = new Set(all.map((r) => r.body.id));
  assert.equal(ids.size, 1);
  assert.equal(await madeBy(who.id), 1);
  const { object_key: key, upload_id: upload } = await world.row([...ids][0] ?? "");
  const calls = world.door.calls.filter((call) => call.includes(key));
  const opened = calls.filter((call) => call.startsWith("POST")).length;
  const aborted = calls.filter((call) => call.startsWith("DELETE")).length;
  assert.equal(opened - aborted, 1, "one upload stays open at the store");
  assert.deepEqual(await world.store.parts(key, upload), []);
  const other = await world.call(who, line, { ...sent, body: plan(film, { kind: "trailer" }) });
  assert.deepEqual([other.status, other.body.code], [409, "IDEMPOTENCY_CONFLICT"]);
});

test("VD-202 a wrong kind, type, size, count or target is refused before anything is made", async () => {
  const who = await world.person();
  const [mine, second] = [await world.drama(who), await world.drama(who)];
  const line = `POST dramas/${mine.drama}/uploads`;
  const { checksums } = trailer;
  const bad = [
    { ...trailer, type: "image/png" },
    { ...trailer, type: "video/avi" },
    { ...trailer, bytes: 0 },
    { ...trailer, bytes: 4 * 1024 ** 3 + 1 },
    { ...trailer, bytes: PART + 1 },
    { ...trailer, checksums: ["short"] },
    { ...trailer, checksums: [] },
    { ...trailer, episode_id: mine.episode },
    { ...trailer, kind: "episode" },
    { ...trailer, owner_id: who.id },
    { kind: "cover", type: "video/mp4", bytes: 9, checksums },
    { kind: "cover", type: "image/png", bytes: 10 * 1024 ** 2, checksums },
  ];
  const answers = await Promise.all(bad.map((body) => world.call(who, line, { body })));
  assert.deepEqual(
    answers.map((r) => r.body.code),
    bad.map(() => "VALIDATION_FAILED"),
  );
  const elsewhere = { ...trailer, kind: "episode", episode_id: second.episode };
  const wrong = await world.call(who, line, { body: elsewhere });
  assert.equal(wrong.status, 404, "an episode of another drama");
  const keyless = await world.call(who, line, { body: trailer, key: "short" });
  assert.equal(keyless.body.code, "IDEMPOTENCY_KEY_REQUIRED");
  assert.equal(await madeBy(who.id), 0);
});

/** A creator with a drama, and one more start of its trailer. */
async function asker() {
  const who = await world.person();
  const { drama } = await world.drama(who);
  const ask = () => world.call(who, `POST dramas/${drama}/uploads`, { body: trailer });
  return { who, drama, ask };
}

test("VD-202 ten unfinished uploads, also in a race; a passed deadline gives the place back", async () => {
  const { ask } = await asker();
  const race = await Promise.all(Array.from({ length: 14 }, ask));
  const made = race.filter((r) => r.status === 201);
  assert.equal(made.length, 10);
  assert.equal(race.filter((r) => r.body.code === "UPLOAD_LIMIT").length, 4);
  const late = "update app.media_assets set expires_at = now() where id = $1";
  await world.admin.query(late, [made[0]?.body.id]);
  assert.equal((await ask()).status, 201);
  assert.equal((await ask()).status, 429);
});

test("VD-202 two hundred uploads a day, whatever became of them", async () => {
  const { who, drama, ask } = await asker();
  await world.admin.query(
    `insert into app.media_assets (owner_id, drama_id, kind, bytes, checksums, object_key, state)
       select $1, $2::uuid, 'trailer', 1, '{x}', 'test/' || $2::uuid || '/' || n, 'expired'
       from generate_series(1, 199) n`,
    [who.id, drama],
  );
  assert.equal((await ask()).status, 201);
  assert.equal((await ask()).body.code, "UPLOAD_LIMIT");
  const yesterday = "update app.media_assets set created_at = now() - interval '25 hours'";
  await world.admin.query(`${yesterday} where owner_id = $1`, [who.id]);
  assert.equal((await ask()).status, 201);
});

test("VD-203 strangers get 404 on every door, guests and ended sessions 401", async () => {
  const { who, drama, id } = await world.begin(small);
  const stranger = await world.person();
  await world.drama(stranger);
  const doors = [
    { line: `POST dramas/${drama}/uploads`, sent: { body: trailer } },
    { line: `GET uploads/${id}`, sent: {} },
    { line: `POST uploads/${id}/parts`, sent: { body: { numbers: [1] } } },
    { line: `POST uploads/${id}/finish`, sent: {} },
    { line: `DELETE uploads/${id}`, sent: {} },
  ];
  /** @param {import("../dist/test/studio.js").Person | null} as @param {string} code */
  async function allAnswer(as, code) {
    const got = await Promise.all(doors.map(({ line, sent }) => world.call(as, line, sent)));
    assert.deepEqual(
      got.map((r) => r.body.code),
      doors.map(() => code),
    );
  }
  await allAnswer(stranger, "NOT_FOUND");
  await allAnswer(null, "NOT_AUTHENTICATED");
  // A published drama is public, its uploads are not.
  await world.admin.query(
    `update app.dramas set state = 'published', published_at = now(), rating = 'U', ai_made = false,
       genres = '{family}' where id = $1`,
    [drama],
  );
  await allAnswer(stranger, "NOT_FOUND");
  assert.equal((await world.call(who, "POST me/session/end")).status, 200);
  await allAnswer(who, "SESSION_EXPIRED");
  assert.equal((await world.row(id)).state, "uploading");
});

test("VD-203 addresses are signed only for missing parts, for 15 minutes, and never reach a log", async () => {
  const upload = await world.begin(film);
  const { who, id } = upload;
  await world.fill(upload, film, [2]);
  const grants = await world.grants(who, id, [1, 2, 3]);
  assert.deepEqual(
    grants.map((grant) => [grant.number, new URL(grant.url).searchParams.get("X-Amz-Expires")]),
    [
      [1, "900"],
      [3, "900"],
    ],
  );
  const wrong = [[], [0], [4], [1, 1], ["1"], Array.from({ length: 101 }, (_, i) => i + 1)];
  const line = `POST uploads/${id}/parts`;
  const got = await Promise.all(wrong.map((n) => world.call(who, line, { body: { numbers: n } })));
  assert.deepEqual(
    got.map((r) => r.status),
    wrong.map(() => 400),
  );
  assert.doesNotMatch(world.api.logs.join("\n"), /X-Amz|Signature|localtest|uploadId/iu);
});

test("VD-202 a start that died before the store answered is carried on by the next call", async () => {
  const upload = await world.begin(small);
  const { who, id } = upload;
  await world.admin.query("update app.media_assets set upload_id = null where id = $1", [id]);
  assert.deepEqual((await world.call(who, `GET uploads/${id}`)).body.present, []);
  await world.fill(upload, small);
  assert.equal((await world.call(who, `POST uploads/${id}/finish`)).body.state, "queued");
});

test("VD-201 without a store the API starts, and an upload is a 503 that leaves no row", async () => {
  const off = await studio("upoff", testdb, { STORE_SECRET: "" });
  try {
    const who = await off.person();
    const { drama } = await off.drama(who);
    const refused = await off.call(who, `POST dramas/${drama}/uploads`, { body: trailer });
    assert.deepEqual([refused.status, refused.body.code], [503, "STORE_UNAVAILABLE"]);
    assert.equal((await off.admin.query("select from app.media_assets")).rowCount, 0);
  } finally {
    await off.close();
  }
});

test("VD-202 a cover is one address for one exact picture, then one job", async () => {
  const who = await world.person();
  const { drama } = await world.drama(who);
  const picture = plan(small, { kind: "cover", type: "image/png" });
  const { body } = await world.call(who, `POST dramas/${drama}/uploads`, { body: picture });
  const finish = () => world.call(who, `POST uploads/${body.id}/finish`);
  assert.equal((await finish()).body.code, "UPLOAD_INCOMPLETE");
  const grant = await world.first({ who, id: body.id });
  assert.equal(grant.headers["content-type"], "image/png");
  assert.equal(await send(grant, small), 200);
  assert.deepEqual(await world.grants(who, body.id, [1]), []);
  assert.equal((await finish()).body.state, "queued");
  assert.equal((await world.row(body.id)).jobs, 1);
});
