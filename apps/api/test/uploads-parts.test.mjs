// VD-201, VD-202 and VD-203 through the built API: the doors of a running upload, and a store that is off, silent or angry.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { slowStore } from "@tribe/store/dist/test/front.js";
import * as testdb from "../../../db/testdb.mjs";
import { asked, cut, film, plan, send, small, studio } from "../dist/test/studio.js";

const world = await studio("upparts", testdb);
after(() => world.close());
const trailer = plan(small, { kind: "trailer" });

test("VD-203 strangers get 404 on every door, guests and ended sessions 401", async () => {
  const { who, drama, id } = await world.begin(small);
  const stranger = await world.person();
  await world.drama(stranger);
  const calls = world.door.calls.length;
  const doors = [
    { line: `POST dramas/${drama}/uploads`, sent: { body: { files: [trailer] } } },
    { line: `GET uploads/${id}`, sent: {} },
    { line: `POST uploads/${id}/parts`, sent: { body: { parts: asked(small) } } },
    { line: `POST uploads/${id}/finish`, sent: {} },
    { line: `DELETE uploads/${id}`, sent: {} },
  ];
  /** @param {import("../dist/test/studio.js").Person | null} as @param {string} code */
  async function allAnswer(as, code) {
    const got = await Promise.all(doors.map(({ line, sent }) => world.call(as, line, sent)));
    for (const { body } of got) assert.equal(body.code, code);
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
  const rows = await world.admin.query("select from app.media_assets where drama_id = $1", [drama]);
  assert.equal(rows.rowCount, 1);
  assert.equal(world.door.calls.length, calls, "none of it reached the store");
});

test("VD-203 addresses are signed only for missing parts, for 15 minutes, and never reach a log", async () => {
  const upload = await world.begin(film);
  await world.fill(upload, film, [2]);
  const grants = await world.grants(upload, film);
  assert.deepEqual(
    grants.map((grant) => [grant.number, new URL(grant.url).searchParams.get("X-Amz-Expires")]),
    [
      [1, "900"],
      [3, "900"],
    ],
  );
  const [one] = asked(film, [1]);
  assert.ok(one);
  const wrong = [
    [],
    [{ ...one, number: 0 }],
    [{ ...one, number: 4 }],
    [one, one],
    [{ number: 1 }],
    [{ ...one, checksum: "short" }],
    Array.from({ length: 101 }, (_, i) => ({ ...one, number: i + 1 })),
  ];
  const line = `POST uploads/${upload.id}/parts`;
  const got = await Promise.all(
    wrong.map((parts) => world.call(upload.who, line, { body: { parts } })),
  );
  for (const { status } of got) assert.equal(status, 400);
  assert.doesNotMatch(world.api.logs.join("\n"), /X-Amz|Signature|localtest|uploadId/iu);
});

test("VD-203 the life of an upload is 7 days from its last part, not from its last question", async () => {
  const upload = await world.begin(film);
  /** The row as it was so many days ago. @param {number} days */
  const age = (days) =>
    world.admin.query(
      `update app.media_assets set created_at = created_at - make_interval(days => $2),
         expires_at = expires_at - make_interval(days => $2) where id = $1`,
      [upload.id, days],
    );
  /** Days left after a look. */
  const left = async () => {
    const { body } = await world.call(upload.who, `GET uploads/${upload.id}`);
    return Math.round((Date.parse(body.expires_at) - Date.now()) / 86_400_000);
  };
  await age(6);
  assert.equal(await left(), 1);
  await world.grants(upload, film);
  assert.equal(await left(), 1, "asking for addresses is not sending");
  await world.fill(upload, film, [1]);
  assert.equal(await left(), 7);
  await age(8);
  const { body } = await world.call(upload.who, `GET uploads/${upload.id}`);
  assert.equal(body.state, "expired");
  const line = `POST uploads/${upload.id}/parts`;
  const late = await world.call(upload.who, line, { body: { parts: asked(film, [2]) } });
  assert.deepEqual([late.status, late.body.code], [410, "UPLOAD_EXPIRED"]);
});

test("VD-202 a cover is one address for one exact picture, then one job", async () => {
  const who = await world.person();
  const { drama } = await world.drama(who);
  const picture = plan(small, { kind: "cover", type: "image/png" });
  const [id] = await world.start(who, drama, [picture]);
  const finish = () => world.call(who, `POST uploads/${id}/finish`);
  assert.equal((await finish()).body.code, "UPLOAD_INCOMPLETE");
  const grant = await world.first({ who, id }, small);
  assert.equal(grant.headers["content-type"], "image/png");
  assert.equal(await send(grant, small), 200);
  assert.deepEqual(await world.grants({ who, id }, small), []);
  assert.equal((await finish()).body.state, "queued");
  assert.equal((await world.row(id)).jobs, 1);
});

test("VD-202 a cover keeps its picture while the address for it lives", async () => {
  const who = await world.person();
  const { drama } = await world.drama(who);
  const [id] = await world.start(who, drama, [plan(small, { kind: "cover", type: "image/png" })]);
  const other = Buffer.from("two other pics");
  const first = await world.first({ who, id }, other);
  const ask = () => world.call(who, `POST uploads/${id}/parts`, { body: { parts: asked(small) } });
  const refused = await ask();
  assert.deepEqual([refused.status, refused.body.code], [409, "MOVE_REFUSED"]);
  assert.equal(
    (await world.grants({ who, id }, other)).length,
    1,
    "the same picture as often as he likes",
  );
  await world.admin.query(
    "update app.media_assets set granted_at = now() - interval '16 minutes' where id = $1",
    [id],
  );
  const { body } = await ask();
  assert.ok(body.parts[0]);
  assert.equal(await send(first, other), 200);
  assert.equal(await send(body.parts[0], small), 200);
  assert.equal((await world.call(who, `POST uploads/${id}/finish`)).body.state, "queued");
});

test("VD-203 addresses given just before the end outlive it, and their parts save the upload", async () => {
  const upload = await world.begin(film);
  await world.admin.query(
    "update app.media_assets set expires_at = now() + interval '2 seconds' where id = $1",
    [upload.id],
  );
  /** Hours the upload has left. */
  const left = async () =>
    ((await world.row(upload.id)).expires_at.getTime() - Date.now()) / 3_600_000;
  const grants = await world.grants(upload, film, [1, 2]);
  const hours = await left();
  assert.ok(hours > 0.9 && hours <= 1, `${hours} hours: asking alone gives one hour, no more`);
  await new Promise((resolve) => setTimeout(resolve, 2100));
  for (const grant of grants)
    assert.equal(await send(grant, cut(film)[grant.number - 1] ?? film), 200);
  assert.equal((await world.grants(upload, film, [3])).length, 1);
  assert.ok((await left()) > 167);
});

test("VD-203 the extra hour for a question is given once; only a part moves the end again", async () => {
  const upload = await world.begin(film);
  /** The row as it was so many minutes ago. @param {number} minutes */
  const age = (minutes) =>
    world.admin.query(
      `update app.media_assets set granted_at = granted_at - make_interval(mins => $2),
         expires_at = expires_at - make_interval(mins => $2) where id = $1`,
      [upload.id, minutes],
    );
  /** Minutes the upload has left. */
  const left = async () =>
    Math.round(((await world.row(upload.id)).expires_at.getTime() - Date.now()) / 60_000);
  await age(7 * 24 * 60 - 10);
  await world.grants(upload, film, [1]);
  assert.equal(await left(), 60);
  await age(50);
  await world.grants(upload, film, [1]);
  assert.equal(await left(), 10, "asked again and nothing sent");
  await world.fill(upload, film, [1]);
  await world.grants(upload, film, [2]);
  assert.equal(await left(), 7 * 24 * 60);
});

test("VD-201 without a store the API starts, and an upload is a 503 that leaves no row", async () => {
  const off = await studio("upoff", testdb, { STORE_SECRET: "" });
  try {
    const who = await off.person();
    const { drama } = await off.drama(who);
    const body = { files: [trailer] };
    const refused = await off.call(who, `POST dramas/${drama}/uploads`, { body });
    assert.deepEqual([refused.status, refused.body.code], [503, "STORE_UNAVAILABLE"]);
    assert.equal((await off.admin.query("select from app.media_assets")).rowCount, 0);
  } finally {
    await off.close();
  }
});

test("VD-201 a silent store is a 503 within 10 seconds, and everything else still answers", async () => {
  const silent = await slowStore();
  const mute = await studio("upmute", testdb, { STORE_ENDPOINT: silent.url });
  try {
    const { who, id } = await mute.begin(small);
    const began = Date.now();
    const parts = mute.call(who, `POST uploads/${id}/parts`, { body: { parts: asked(small) } });
    assert.equal((await mute.call(who, `GET uploads/${id}`)).status, 200);
    const { status, body } = await parts;
    assert.deepEqual([status, body.code], [503, "STORE_UNAVAILABLE"]);
    assert.ok(Date.now() - began < 10_000, `${Date.now() - began} ms`);
  } finally {
    await mute.close();
    silent.close();
  }
});

test("VD-201 what an angry store says reaches neither the creator nor a log", async () => {
  const { who, id } = await world.begin(small);
  await world.fill({ who, id }, small);
  const { object_key: key } = await world.row(id);
  const told = `<Error><Code>Teapot</Code><Message>${key}?X-Amz-Signature=1</Message></Error>`;
  const heal = world.door.plant((req) => req.url?.includes(id) === true, told);
  const lines = [`GET uploads/${id}`, `POST uploads/${id}/finish`];
  const body = { parts: asked(small) };
  const got = await Promise.all([
    ...lines.map((line) => world.call(who, line)),
    world.call(who, `POST uploads/${id}/parts`, { body }),
  ]);
  heal();
  for (const answer of got) assert.equal(answer.body.code, "STORE_UNAVAILABLE");
  const seen = JSON.stringify(got) + world.api.logs.join("\n");
  assert.ok(!seen.includes("X-Amz") && !seen.includes(key) && !seen.includes("Teapot"));
});
