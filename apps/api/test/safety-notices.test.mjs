// VD-706 to VD-708 through the API: the notice in both languages, the appeal, the second reader and the record.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";
import { removal, rowsOf } from "../../../db/test/safety-kit.ts";

const { db, call, close } = await served("notices");
after(close);
/** A drama whose owner has a session, removed with a strike. */
async function removed() {
  const [d, owner] = [await db.drama(), await db.person()];
  await db.admin("update app.channels set owner_id = $2 where id = $1", [d.channel, owner.id]);
  await db.admin("update app.dramas set owner_id = $2 where id = $1", [d.id, owner.id]);
  const { staff, caseId } = await removal(db, { strike: true, drama: d });
  return { d, owner, staff, caseId };
}

test("the owner reads the rule, the act and the last day to appeal, in Hindi and in English", async () => {
  const { owner } = await removed();
  assert.equal((await call("GET /me/notices")).status, 401);
  assert.deepEqual((await call("GET /me/notices", null, await db.person())).body.items, []);
  const items = rowsOf((await call("GET /me/notices", null, owner)).body.items);
  assert.deepEqual(items.map((n) => String(n.kind)).sort(), ["removed", "warning"]);
  const n = items.find((x) => x.kind === "removed");
  assert.equal(n?.appeal, "possible");
  const last = (Date.parse(String(n.appealUntil)) - Date.now()) / 86_400_000;
  assert.ok(last > 364 && last <= 365);
  assert.match(JSON.stringify(n.en), /your drama.*violence.*appeal/is);
  assert.match(JSON.stringify(n.hi), /ड्रामा.*हिंसा.*अपील/su);
  assert.doesNotMatch(JSON.stringify(items), /undefined|NaN/);
});

test("the appeal goes to a second person, and the owner reads the end of it", async () => {
  const { d, owner, staff, caseId } = await removed();
  const items = rowsOf((await call("GET /me/notices", null, owner)).body.items);
  const notice = String(items.find((n) => n.kind === "removed")?.id);
  const send = `POST /me/notices/${notice}/appeal`;
  const words = { text: "marker-appeal-text" };
  assert.equal((await call(send, words)).status, 401);
  assert.equal((await call(send, words, await db.person())).status, 404);
  assert.equal((await call(send, { text: "" }, owner)).status, 400);
  assert.equal((await call(send, words, owner)).status, 201);
  assert.equal((await call(send, words, owner)).status, 409);
  const second = await db.staff("reviewer");
  const open = rowsOf((await call("GET /staff/appeals", null, second)).body.items);
  assert.doesNotMatch(JSON.stringify(open), /marker/, "the words are read in the case file");
  const file = await call(`GET /staff/cases/${caseId}`, null, second);
  assert.match(JSON.stringify(file.body), /marker-appeal-text/);
  const decide = `POST /staff/appeals/${String(open.find((a) => a.caseId === caseId)?.id)}/decide`;
  assert.equal((await call(decide, { outcome: "overturned" }, staff)).status, 403);
  assert.equal((await call(decide, { outcome: "overturned" }, second)).status, 200);
  assert.equal((await call(decide, { outcome: "overturned" }, second)).status, 409);
  const later = rowsOf((await call("GET /me/notices", null, owner)).body.items);
  assert.equal(later.find((n) => n.id === notice)?.appeal, "overturned");
  assert.ok(later.some((n) => n.kind === "lifted"));
  const [row] = await db.admin("select held from app.dramas where id = $1", [d.id]);
  assert.equal(row?.held, false);
});

test("a creator sees their own record: what counts, until when, and how many uploads a day", async () => {
  const { owner } = await removed();
  assert.equal((await call("GET /me/standing")).status, 401);
  const mine = (await call("GET /me/standing", null, owner)).body;
  assert.deepEqual(
    rowsOf(mine.strikes).map((s) => [s.level, s.rule]),
    [["warning", "violence"]],
  );
  assert.equal(mine.pausedUntil, null);
  const clean = (await call("GET /me/standing", null, await db.person())).body;
  assert.deepEqual([clean.strikes, Number(clean.uploadsPerDay) > 0], [[], true]);
  const none = await call(`POST /me/notices/${randomUUID()}/appeal`, { text: "abc" }, owner);
  assert.equal(none.status, 404);
});
