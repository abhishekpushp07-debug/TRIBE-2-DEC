// VD-516.12: staff change the platform's words without a release, and every API process holds to them at once.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { served } from "./safety-api.ts";

const { db, api, call, twin, close } = await served("cmwords");
after(close);
const other = await twin();
const { episodes } = await db.drama(5, 5);

/** What becomes of a text sent to one of the two processes. @param {typeof call} door @param {string} text */
async function verdict(door, text) {
  const [who, id] = [await db.person(), randomUUID()];
  await db.admin("insert into app.channels (owner_id, name) values ($1, 'Viewer')", [who.id]);
  const sent = await door(`POST /episodes/${episodes[0] ?? ""}/comments`, { id, text }, who);
  assert.equal(sent.status, 200);
  const [row] = await db.admin("select reason from app.comments where id = $1", [id]);
  return row?.reason ?? null;
}
const log = () =>
  db.admin("select staff_id, act, reason, at from app.staff_log where not refused order by at");

test("a word that staff add holds on both processes and shows again when it is taken out, with one log line each", async () => {
  const [senior, reviewer] = [await db.staff("senior"), await db.staff("reviewer")];
  const text = "What a zigzaggy idea";
  for (const door of [call, other.call]) assert.equal(await verdict(door, text), null);
  const added = await call("PUT /staff/words", { word: "ZígZaggy", category: "abuse" }, senior);
  assert.equal(added.status, 200, JSON.stringify(added.body));
  const again = await call("PUT /staff/words", { word: "zigzaggy", category: "abuse" }, senior);
  assert.equal(again.body.id, added.body.id, "one word, however it is written");
  for (const door of [call, other.call]) assert.equal(await verdict(door, text), "WORD");
  const list = await call("GET /staff/words", null, reviewer);
  assert.ok(JSON.stringify(list.body).includes("ZígZaggy"));
  const path = `/staff/words/${String(added.body.id)}`;
  assert.equal((await call(`DELETE ${path}`, null, reviewer)).status, 403);
  assert.equal((await call(`DELETE ${path}`, null, senior)).status, 200);
  assert.equal((await call(`DELETE ${path}`, null, senior)).status, 404);
  for (const door of [call, other.call]) assert.equal(await verdict(door, text), null);
  const lines = await log();
  assert.deepEqual(
    lines.map(({ staff_id, act, reason }) => [staff_id, act, reason]),
    [
      [senior.id, "word.add", "abuse"],
      [senior.id, "word.remove", "abuse"],
    ],
  );
  assert.ok(lines.every((line) => line.at instanceof Date));
  assert.doesNotMatch(JSON.stringify(lines) + api.logs.join(""), /z[ií]gzaggy|What a/iu);
});

test("a phrase that is fine spares an ordinary comment, and nobody but staff reads or changes the list", async () => {
  const [senior, creator] = [await db.staff("senior"), await db.person()];
  assert.equal(await verdict(call, "that kutta scene was funny"), "WORD");
  const fine = { word: "kutta scene", category: "fine" };
  const spared = await call("PUT /staff/words", fine, senior);
  assert.equal(await verdict(other.call, "that kutta scene was funny"), null);
  assert.equal(await verdict(other.call, "kutta scene, tu kutta"), "WORD", "only the phrase");
  await call(`DELETE /staff/words/${String(spared.body.id)}`, null, senior);
  for (const body of [
    { word: "x", category: "own" },
    { word: "", category: "abuse" },
    { word: "!!!", category: "abuse" },
    { word: "a".repeat(61), category: "abuse" },
  ])
    assert.equal((await call("PUT /staff/words", body, senior)).status, 400, JSON.stringify(body));
  assert.equal((await call("GET /staff/words", null, creator)).status, 404);
  assert.equal((await call("PUT /staff/words", fine, creator)).status, 404);
  assert.equal((await call("GET /staff/words")).status, 401);
  const sql = "select app.staff_word('zz', 'zz', 'abuse')";
  await assert.rejects(db.as(creator.id, sql), { code: "TS003" });
});
