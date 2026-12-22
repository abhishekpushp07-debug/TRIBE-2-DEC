// VD-707.02: whoever decided first never opens, takes or decides the appeal. The database refuses it and writes it down.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { after, test } from "node:test";
import { appealed, judged, settled } from "../../../db/test/appeal-kit.ts";
import { served } from "../../../db/test/safety-api.ts";
import { rowsOf } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";

const world = await served("reviewer");
const { db, call } = world;
after(world.close);
const won = { outcome: "overturned" };

/** One more staff session of the same person, as a second login makes one. @param {{ id: string }} staff */
async function loginAgain({ id }) {
  const token = randomBytes(32).toString("base64url");
  await db.admin("insert into app.staff_sessions (account_id, token_hash) values ($1, $2)", [
    id,
    createHash("sha256").update(token).digest(),
  ]);
  return { token };
}
/** The person gets one more role from the two admins who gave the first. @param {string} id @param {string} role */
const promote = (id, role) =>
  db.admin(
    `insert into app.staff_roles (account_id, role, days, asked_by, approved_by, starts_at, ends_at)
     select account_id, $2, 30, asked_by, approved_by, now(), now() + interval '30 days' from app.staff_roles where account_id = $1 limit 1`,
    [id, role],
  );

test("six ways for the first reviewer to open, take or decide: six times SAME_REVIEWER, six log rows, the appeal unchanged", async () => {
  const { owner, staff: first, caseId } = await judged(db, true);
  const id = await appealed(world, owner, "removed");
  const row = async () => (await db.admin("select * from app.appeals where id = $1", [id]))[0];
  const before = await row();
  const at = `/staff/appeals/${id}`;
  const over = "select app.appeal_decide($1, 'overturned') as out";
  const ways = {
    open: () => call(`GET ${at}`, null, first),
    take: () => call(`POST ${at}/take`, {}, first),
    decide: () => call(`POST ${at}/decide`, won, first),
    "changed role": async () => {
      await promote(first.id, "senior");
      return call(`POST ${at}/decide`, won, first);
    },
    "second login": async () => call(`POST ${at}/decide`, won, await loginAgain(first)),
  };
  for (const [way, go] of Object.entries(ways)) {
    const { status, body } = await go();
    assert.deepEqual([status, body.code], [403, "SAME_REVIEWER"], way);
  }
  const [sql] = await db.as(first.id, over, [id]);
  assert.deepEqual(sql, { out: { refused: "SAME_REVIEWER" } }, "SQL as the staff role");
  const log = await db.admin(
    "select act, case_id from app.staff_log where staff_id = $1 and refused and subject = $2 and reason = 'SAME_REVIEWER' order by at",
    [first.id, id],
  );
  const acts = ["open", "take", "decide", "decide", "decide", "decide"];
  assert.deepEqual(
    log,
    acts.map((act) => ({ act: `appeal.${act}`, case_id: caseId })),
  );
  const all = await db.admin("select from app.staff_log where staff_id = $1 and refused", [
    first.id,
  ]);
  assert.equal(all.length, 6, "each refusal is written once");
  assert.deepEqual(await row(), before);
});

test("below the functions the table refuses the first reviewer too, and nobody writes it by hand", async () => {
  const { owner, staff: first } = await judged(db);
  const id = await appealed(world, owner, "removed");
  for (const set of ["decided_by = $2, outcome = 'upheld', decided_at = now()", "taken_by = $2"]) {
    const byHand = `update app.appeals set ${set} where id = $1`;
    await assert.rejects(db.admin(byHand, [id, first.id]), { code: "23514" });
    await assert.rejects(db.as(first.id, byHand, [id, first.id]), { code: "42501" });
  }
});

test("the first reviewer sees it in no list, is never given it as the next one, and does not read its words in the case", async () => {
  const { owner, staff: first, caseId } = await judged(db);
  const id = await appealed(world, owner, "removed");
  const ids = async (/** @type {{ token: string }} */ who) =>
    rowsOf((await call("GET /staff/appeals", null, who)).body.items).map((a) => a.id);
  assert.ok(!(await ids(first)).includes(id));
  for (;;) {
    const next = await call("POST /staff/appeals/next", {}, first);
    if (next.status === 404) break;
    assert.notEqual(next.body.id, id);
  }
  const file = async (/** @type {{ token: string }} */ who) =>
    JSON.stringify((await call(`GET /staff/cases/${caseId}`, null, who)).body);
  assert.doesNotMatch(await file(first), /please look again/);
  const second = await db.staff("reviewer");
  assert.match(await file(second), /please look again/);
  assert.ok((await ids(second)).includes(id));
  const opened = await call(`GET /staff/appeals/${id}`, null, second);
  assert.deepEqual([opened.status, opened.body.text], [200, "please look again"]);
});

test("one appeal goes to one person for 15 minutes, then back to the list", async () => {
  const { owner } = await judged(db);
  const id = await appealed(world, owner, "removed");
  const [one, two] = [await db.staff("reviewer"), await db.staff("reviewer")];
  const both = await Promise.all(
    [one, two].map((who) => call(`POST /staff/appeals/${id}/take`, {}, who)),
  );
  assert.deepEqual(both.map((a) => a.status).sort(), [200, 409]);
  const [holder, other] = both[0]?.status === 200 ? [one, two] : [two, one];
  assert.equal((await call(`POST /staff/appeals/${id}/take`, {}, holder)).status, 200, "again");
  assert.equal((await call(`POST /staff/appeals/${id}/decide`, won, other)).status, 409);
  await db.admin(
    "update app.appeals set taken_until = taken_until - interval '15 minutes' where id = $1",
    [id],
  );
  assert.equal((await call(`POST /staff/appeals/${id}/take`, {}, other)).status, 200);
  assert.equal((await call(`POST /staff/appeals/${id}/decide`, won, holder)).status, 409);
  assert.equal((await call(`POST /staff/appeals/${id}/decide`, won, other)).status, 200);
  assert.equal((await call(`POST /staff/appeals/${id}/take`, {}, holder)).status, 409, "decided");
});

test("reviewers who ask at the same moment get different appeals, each once, what is due first before the rest", async () => {
  const staff = [];
  for (let i = 0; i < 4; i++) staff.push(await db.staff("reviewer"));
  while ((await call("POST /staff/appeals/next", {}, staff[0])).status === 200); // what the tests above left
  const mine = new Map();
  for (let i = 0; i < 12; i++) {
    const { owner, staff: first } = await judged(db);
    mine.set(await appealed(world, owner, "removed"), first.id);
  }
  /** @type {unknown[][]} */
  const given = await Promise.all(
    [...staff, ...staff].map(async (who) => {
      const got = [];
      for (;;) {
        const { status, body } = await call("POST /staff/appeals/next", {}, who);
        if (status === 404) return got;
        assert.notEqual(mine.get(body.id), who.id);
        got.push(body.id);
      }
    }),
  );
  assert.deepEqual(given.flat().sort(), [...mine.keys()].sort());
  for (const got of given) assert.deepEqual(got, got.toSorted(), "the older one first");
});

test("an appeal about something a person decided in the meantime ends with that decision", async () => {
  const { d, owner } = await judged(db);
  const [hold] = await db.worker(
    "select app.restrict('drama', $1, 'hold', 'match', 'copyright', null) as id",
    [d.id],
  );
  const id = await appealed(world, owner, "held");
  const [r] = await db.admin("select case_id from app.restrictions where id = $1", [hold?.id]);
  const staff = await db.staff("reviewer");
  await db.as(staff.id, "select app.case_claim($1, 1)", [r?.case_id]);
  await db.as(staff.id, "select app.case_decide($1, 2, 'no_breach', false)", [r?.case_id]);
  await shift(db).round();
  const [end] = await db.admin("select outcome, decided_by from app.appeals where id = $1", [id]);
  assert.deepEqual(end, { outcome: "overturned", decided_by: null });
  const second = await db.staff("reviewer");
  assert.equal((await call(`POST /staff/appeals/${id}/decide`, won, second)).status, 409);
  await settled(world, await appealed(world, owner, "removed"), won);
});
