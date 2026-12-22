// VD-713: the AI label as its creator and the staff meet it, and what the creator states about a real person.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";
import { owned, rowsOf } from "../../../db/test/safety-kit.ts";

const { db, call, close } = await served("ailabel");
after(close);

/** @typedef {import("../../../db/test/safety-kit.ts").Person} Person */
/** @param {string} id */
const labelOf = async (id) =>
  (await db.admin("select ai_made, ai_locked from app.dramas where id = $1", [id]))[0];
/** What the creator was told about one thing, the newest first. @param {Person} owner @param {string} id */
const told = async (owner, id) =>
  rowsOf((await call("GET /me/notices", null, owner)).body.items).filter((n) => n.targetId === id);
/** Somebody turns the creator's own switch off. @param {Person | undefined} who @param {string} id */
async function turnOff(who, id) {
  const now = await call(`GET /dramas/${id}`, null, who);
  const match = Number(now.body.revision ?? 1);
  return call(`PATCH /dramas/${id}`, { ai_made: false }, { ...who, match });
}
const MARK = {
  c2pa: true,
  sources: ["trainedAlgorithmicMedia"],
  ai: "yes",
  maker: "Adobe Firefly",
};
/** The media worker has read a file of this drama. @param {string} episode @param {object} marks */
const read = (episode, marks) =>
  db.worker("update app.media_assets set ai_marks = $2 where episode_id = $1", [episode, marks]);
const OFF = "update app.dramas set ai_made = false where id = $1";
const OPEN = { ai_made: false, ai_locked: false };
const NEW_FILE = `insert into app.media_assets (owner_id, drama_id, episode_id, kind, bytes, checksums, object_key)
  select owner_id, drama_id, id, 'episode', 1, '{x}', 'again/' || id from app.episodes where id = $1`;

test("VD-713.01 staff label five dramas that said no, always with a reason, and nobody else takes a label off", async () => {
  const staff = await db.staff("reviewer");
  const five = await Promise.all(Array.from({ length: 5 }, () => owned(db)));
  for (const { d } of five) {
    const route = `POST /staff/dramas/${d.id}/label`;
    for (const body of [{ ai: true }, { ai: true, reason: "" }, { ai: true, reason: "because" }])
      assert.equal((await call(route, body, staff)).status, 400);
    assert.deepEqual(await labelOf(d.id), OPEN);
    assert.equal((await call(route, { ai: true, reason: "own_look" }, staff)).status, 200);
  }
  const ids = five.map(({ d }) => d.id);
  const made = await db.admin(
    `select (select count(*)::int from app.dramas where id = any ($1) and ai_made) as labels,
       (select count(*)::int from app.notices where target_id = any ($1) and kind = 'labelled') as notices,
       (select count(*)::int from app.staff_log where subject = any ($1) and act = 'drama.label'
         and reason = 'own_look' and staff_id = $2) as lines`,
    [ids, staff.id],
  );
  assert.deepEqual(made, [{ labels: 5, notices: 5, lines: 5 }]);
  // Somebody else who may write the row: the right that a team will give, lent here by a policy of this test.
  const editor = await db.person();
  await db.admin(
    `create policy lent on app.dramas for all to app_user using ((select app.me()) = '${editor.id}')`,
  );
  for (const { d, owner } of five) {
    assert.equal((await turnOff(owner, d.id)).body.code, "DECLARATION_FINAL");
    assert.equal((await turnOff(await db.person(), d.id)).status, 404);
    assert.equal((await turnOff(undefined, d.id)).status, 401);
    for (const who of [owner.id, editor.id])
      await assert.rejects(db.as(who, OFF, [d.id]), { code: "TR006" });
    assert.deepEqual(await db.as(null, `${OFF} returning id`, [d.id]), []);
    await read(String(d.episodes[0]), { c2pa: false, sources: [], ai: "none" });
    assert.deepEqual(await labelOf(d.id), { ai_made: true, ai_locked: true });
  }
  await db.admin("drop policy lent on app.dramas");
});

/** A drama that said no, whose first file says that AI made it. */
async function marked() {
  const { d, owner } = await owned(db);
  assert.equal((await call(`GET /dramas/${d.id}`, null, owner)).body.ai_locked, false);
  await read(String(d.episodes[0]), MARK);
  const [notice] = await told(owner, d.id);
  return { id: d.id, episodes: d.episodes, owner, notice };
}
/** @param {unknown} id */
const appealOf = (id) => `POST /me/notices/${String(id)}/appeal`;
/** The open appeals about one drama that a person may decide. @param {Person} staff @param {string} id */
const waiting = async (staff, id) =>
  rowsOf((await call("GET /staff/appeals", null, staff)).body.items).filter(
    (a) => a.targetId === id,
  );

test("VD-713.03 a label that a file asked for names its source, and nobody of the channel takes it off", async () => {
  const [{ id, owner, episodes, notice }, other] = [await marked(), await owned(db)];
  const mine = await call(`GET /dramas/${id}`, null, owner);
  assert.deepEqual([mine.body.ai_made, mine.body.ai_locked], [true, true]);
  const refused = await turnOff(owner, id);
  assert.deepEqual([refused.status, refused.body.code], [409, "AI_MARK_FOUND"]);
  assert.deepEqual(refused.body.issues, [{ path: "ai_made", code: "file_mark" }]);
  const { kind, appeal, en, hi } = notice ?? {};
  assert.deepEqual([kind, appeal], ["labelled", "possible"]);
  for (const words of [en, hi]) assert.match(JSON.stringify(words), /Adobe Firefly/);
  assert.equal(rowsOf((await call("GET /me/notices", null, other.owner)).body.items).length, 0);
  await read(String(episodes[0]), MARK); // again after a crash: nothing is told twice
  assert.equal((await told(owner, id)).length, 1);
});

test("VD-713.03 a won appeal takes the label off with one line in the log, and the same file does not bring it back", async () => {
  const [{ id, owner, episodes, notice }, stranger] = [await marked(), await db.person()];
  const words = { text: "marker-I-filmed-this" };
  const sent = [];
  for (const who of [undefined, stranger, owner, owner])
    sent.push((await call(appealOf(notice?.id), words, who)).status);
  assert.deepEqual(sent, [401, 404, 201, 409]);
  assert.equal((await told(owner, id))[0]?.appeal, "open");
  const staff = await db.staff("reviewer");
  const [a = {}] = await waiting(staff, id);
  assert.deepEqual([a.kind, a.category], ["drama", "unlabelled_ai"]);
  const file = await call(`GET /staff/cases/${String(a.caseId)}`, null, staff);
  assert.equal(file.body.maker, "Adobe Firefly");
  assert.match(JSON.stringify(file.body), /marker-I-filmed-this/);
  const decide = `POST /staff/appeals/${String(a.id)}/decide`;
  assert.equal((await call(decide, { outcome: "overturned" }, staff)).status, 200);
  assert.deepEqual(await labelOf(id), OPEN);
  const lines = await db.admin(
    "select act, reason from app.staff_log where (case_id = $1 or subject = $2) and act <> 'case.read'",
    [a.caseId, id],
  );
  assert.deepEqual(lines, [{ act: "appeal.decide", reason: "overturned" }]);
  const heard = (await told(owner, id)).map((n) => `${String(n.kind)} ${String(n.appeal)}`);
  assert.deepEqual(heard, ["label_removed overturned", "labelled overturned"]);
  await read(String(episodes[0]), MARK);
  assert.deepEqual(await labelOf(id), OPEN);
  assert.equal((await turnOff(owner, id)).status, 200);
  await db.admin(NEW_FILE, [episodes[1]]); // a new file with a mark is a new question
  await read(String(episodes[1]), MARK);
  assert.deepEqual(await labelOf(id), { ai_made: true, ai_locked: false });
});

test("VD-713.03 a lost appeal leaves the label, a label by staff goes to another person, and staff can overrule a mark", async () => {
  const [{ d, owner }, first, second] = [
    await owned(db),
    await db.staff("reviewer"),
    await db.staff("reviewer"),
  ];
  const on = { ai: true, reason: "own_look" };
  assert.equal((await call(`POST /staff/dramas/${d.id}/label`, on, first)).status, 200);
  const [n] = await told(owner, d.id);
  assert.equal(n?.appeal, "possible");
  assert.doesNotMatch(JSON.stringify([n.en, n.hi]), /undefined|null/);
  assert.equal((await call(appealOf(n.id), { text: "please" }, owner)).status, 201);
  assert.equal((await waiting(first, d.id)).length, 0);
  const [a] = await waiting(second, d.id);
  const decide = `POST /staff/appeals/${String(a?.id)}/decide`;
  assert.equal((await call(decide, { outcome: "overturned" }, first)).status, 403);
  assert.equal((await call(decide, { outcome: "upheld" }, second)).status, 200);
  assert.deepEqual(await labelOf(d.id), { ai_made: true, ai_locked: true });
  const heard = (await told(owner, d.id)).map((x) => x.kind);
  assert.deepEqual(heard, ["appeal_refused", "labelled"]);
  const { id } = await marked();
  const off = { ai: false, reason: "wrong_label" };
  assert.equal((await call(`POST /staff/dramas/${id}/label`, off, first)).status, 200);
  assert.deepEqual(await labelOf(id), OPEN);
});

test("VD-713.08 a real person made by AI needs that person's yes before the release, and the reviewer reads the statement", async () => {
  const { d, owner } = await owned(db, 5);
  const answers = { picture: "own", story: "own", music: "none", realPerson: true };
  const state = `PUT /dramas/${d.id}/rights`;
  assert.equal((await call(state, answers, owner)).status, 200);
  const release = () => call(`POST /dramas/${d.id}/episodes/release`, { from: 6, to: 6 }, owner);
  const refused = await release();
  assert.deepEqual([refused.status, refused.body.code], [409, "PERSON_CONSENT_MISSING"]);
  assert.match(String(refused.body.title), /person/i);
  assert.deepEqual(refused.body.issues, [{ path: "personConsent", code: "missing" }]);
  const waits =
    "update app.episodes set state = 'published', published_at = now() where id = $1 returning id";
  assert.deepEqual(
    await db.worker(waits, [d.episodes[5]]),
    [],
    "the worker's round passes over it",
  );
  assert.equal((await call(state, { ...answers, personConsent: true }, owner)).status, 200);
  assert.equal((await release()).status, 200);
  const staff = await db.staff("reviewer");
  for (const [kind, id] of [
    ["drama", d.id],
    ["episode", String(d.episodes[5])],
  ]) {
    const c = await db.report(String(id), "impersonation", { kind });
    const file = await call(`GET /staff/cases/${String(c.id)}`, null, staff);
    const { statement } = file.body;
    assert.partialDeepStrictEqual(statement, { realPerson: true, personConsent: true });
    assert.match(JSON.stringify(statement), /"declaredAt":"20/);
  }
  const c = await db.report((await db.drama()).channel, "impersonation", { kind: "channel" });
  assert.equal((await call(`GET /staff/cases/${String(c.id)}`, null, staff)).body.statement, null);
});
