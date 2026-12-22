// VD-719, VD-720 through the API: leave and come back, and the file with one's own data, for its owner alone.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { inflateRawSync } from "node:zlib";
import { issueAccess } from "../dist/src/access/api.js";
import { served } from "../../../db/test/safety-api.ts";
import { owned, rowsOf, signIn } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";

const KEY = "synthetic-access-key-of-this-test"; // used nowhere else
const { db, api, call, close } = await served("accountapi", { ACCESS_TOKEN_KEYS: KEY });
after(close);

test("leave: counted first, confirmed, signed out; come back: whole again", async () => {
  const { d, owner } = await owned(db);
  const reader = await db.person();
  const grant =
    "insert into app.grants (account_id, drama_id, source, source_key) values ($1, $2, 'promo', 'k-1')";
  await db.admin(grant, [reader.id, d.id]);
  assert.equal((await call("GET /me/deletion")).status, 401);
  const before = (await call("GET /me/deletion", null, owner)).body;
  assert.deepEqual([before.state, before.dramas, before.holders], ["none", 1, 1]);
  assert.equal((await call("POST /me/deletion", { confirm: false }, owner)).status, 400);
  const asked = await call("POST /me/deletion", { confirm: true }, owner);
  assert.equal(asked.status, 201);
  assert.match(String(asked.body.receipt), /^R/);
  assert.equal((await call("GET /me/deletion", null, owner)).status, 401, "signed out");
  await signIn(db, owner.id);
  assert.equal((await call("GET /me/deletion", null, owner)).body.state, "waiting");
  assert.equal((await call("POST /me/deletion/undo", null, await db.person())).status, 409);
  assert.equal((await call("POST /me/deletion/undo", null, owner)).status, 200);
  assert.equal((await call("GET /me/deletion", null, owner)).body.state, "none");
  assert.equal(
    (await db.as(null, "select id from app.episodes where drama_id = $1", [d.id])).length,
    6,
  );
});

/** The files of a zip, by the list at its end. @param {Buffer} zip */
function unzip(zip) {
  const end = zip.lastIndexOf(Buffer.from("PK\x05\x06", "latin1"));
  /** @type {Map<string, string>} */
  const files = new Map();
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const [size, name, from] = [
      zip.readUInt32LE(at + 20),
      zip.readUInt16LE(at + 28),
      zip.readUInt32LE(at + 42),
    ];
    const start = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28);
    const body = inflateRawSync(zip.subarray(start, start + size)).toString("utf8");
    files.set(zip.toString("utf8", at + 46, at + 46 + name), body);
    at += 46 + name + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return files;
}
/** @param {string} id @param {{ token: string } | null} who */
const fetchFile = (id, who) =>
  fetch(
    `${api.url}/api/v1/me/exports/${id}/file`,
    who ? { headers: { authorization: `Bearer ${who.token}` } } : {},
  );

test("the file holds the caller's rows in a page, CSV and JSON, never the other person's; five times, then gone", async () => {
  const [me, other] = [await owned(db), await owned(db)];
  await db.admin(
    "update app.channels set name = '=1+1 मेरा', bio = 'marker-me' where owner_id = $1",
    [me.owner.id],
  );
  await db.admin("update app.channels set name = 'x', bio = 'marker-other' where owner_id = $1", [
    other.owner.id,
  ]);
  await db.report(me.d.id, "violence", { who: other.owner.id, text: "marker-other" });
  await db.report(other.d.id, "violence", { who: me.owner.id, text: "marker-me" });
  assert.equal((await call("POST /me/exports", null)).status, 401);
  const asked = await Promise.all([1, 2].map(() => call("POST /me/exports", null, me.owner)));
  assert.equal(new Set(asked.map((r) => r.body.id)).size, 1, "one request at a time");
  const id = String(asked[0]?.body.id);
  assert.equal((await fetchFile(id, me.owner)).status, 404, "not ready");
  await shift(db).round();
  assert.equal(rowsOf((await call("GET /me/exports", null, me.owner)).body.items).length, 1);
  assert.deepEqual((await call("GET /me/exports", null, other.owner)).body.items, []);
  assert.deepEqual(
    [(await fetchFile(id, null)).status, (await fetchFile(id, other.owner)).status],
    [401, 404],
  );
  const answer = await fetchFile(id, me.owner);
  assert.equal(answer.headers.get("content-type"), "application/zip");
  const files = unzip(Buffer.from(await answer.arrayBuffer()));
  const all = [...files.values()].join("\n");
  assert.match(all, /marker-me/);
  assert.doesNotMatch(all, /marker-other|token_hash|\$argon2/);
  assert.doesNotMatch(all, new RegExp(other.owner.id));
  assert.match(files.get("channels.json") ?? "", /"name": "=1\+1 मेरा"/u);
  assert.match(files.get("channels.csv") ?? "", /"'=1\+1 मेरा"/u, "a sheet does not run it");
  assert.match(files.get("index.html") ?? "", /channels.*1/s);
  for (let i = 2; i <= 5; i++) assert.equal((await fetchFile(id, me.owner)).status, 200);
  assert.equal((await fetchFile(id, me.owner)).status, 404);
  assert.deepEqual(await db.admin("select file from app.exports where id = $1", [id]), [
    { file: null },
  ]);
});

test("a file ends after seven days, and at once when its owner leaves", async () => {
  const [a, b] = [await db.person(), await db.person()];
  const ids = [];
  for (const who of [a, b]) ids.push(String((await call("POST /me/exports", null, who)).body.id));
  await shift(db).round();
  await call("POST /me/deletion", { confirm: true }, b);
  const files = "select file is null as gone from app.exports where id = $1";
  assert.deepEqual(
    [await db.admin(files, [ids[0]]), await db.admin(files, [ids[1]])],
    [[{ gone: false }], [{ gone: true }]],
  );
  assert.equal((await fetchFile(String(ids[1]), b)).status, 401);
  await shift(db, 7.1).round();
  assert.deepEqual(await db.admin(files, [ids[0]]), [{ gone: true }]);
  assert.equal((await fetchFile(String(ids[0]), a)).status, 404, "on the eighth day");
});

test("leaving waits a day after a forgotten PIN, and a phone signed out a moment ago cannot do it", async () => {
  const me = await db.person();
  /** @param {string} age */
  const reset = (age) =>
    db.admin("update app.accounts set pin_reset_at = now() - $2::interval where id = $1", [
      me.id,
      age,
    ]);
  await reset("1 hour");
  const held = await call("POST /me/deletion", { confirm: true }, me);
  assert.deepEqual([held.status, held.body.code], [409, "HELD_AFTER_RESET"]);
  assert.ok(Date.parse(String(held.body.opensAt)) > Date.now() + 22 * 3_600_000, "it says when");
  assert.equal((await call("GET /me/deletion", null, me)).body.state, "none", "nothing has begun");
  await reset("25 hours");
  const rows = await db.admin("select id from app.sessions where account_id = $1", [me.id]);
  const sessionId = String(rows[0]?.id);
  // The ten-minute token of the app: a read believes it without the database.
  const { accessToken } = issueAccess(
    [KEY],
    { accountId: me.id, sessionId, generation: 1, shared: false },
    { now: new Date(), sessionEnds: new Date(Date.now() + 3_600_000) },
  );
  const phone = { id: me.id, token: accessToken };
  assert.equal((await call("GET /me/deletion", null, phone)).status, 200);
  await db.admin(
    "update app.sessions set revoked_at = now(), end_reason = 'signed_out' where id = $1",
    [sessionId],
  );
  const late = await call("POST /me/deletion", { confirm: true }, phone);
  assert.deepEqual([late.status, late.body.code], [401, "SESSION_EXPIRED"]);
  assert.deepEqual(
    await db.admin("select 1 from app.deletions where account_id = $1", [me.id]),
    [],
  );
});
