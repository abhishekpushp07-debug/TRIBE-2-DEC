// VD-707.07: a viewer whose report was rejected asks once for another person's look, signed in or with the ticket alone.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { removed, settled } from "../../../db/test/appeal-kit.ts";
import { served } from "../../../db/test/safety-api.ts";
import { rowsOf, shown } from "../../../db/test/safety-kit.ts";

const world = await served("second");
const { db, call } = world;
after(world.close);
const LOOK = "POST /public/reports/second-look";

/** A report by somebody, or by nobody who is known. @param {import("../../../db/test/safety-kit.ts").Person} [who] */
async function reported(who) {
  const d = await db.drama();
  const body = { kind: "drama", id: d.id, category: "violence", text: "marker" };
  const filed = await call("POST /public/reports", body, who);
  assert.equal(filed.status, 201);
  const [c] = await db.admin("select id, version from app.cases where target_id = $1", [d.id]);
  const ticket = { receipt: String(filed.body.receipt), code: String(filed.body.code) };
  return { d, who, ticket, caseId: String(c?.id), version: c?.version };
}
/** @param {import("../../../db/test/safety-kit.ts").Staff} staff @param {{ caseId: string, version: unknown }} c @param {string} decision */
async function decide(staff, { caseId, version }, decision) {
  await db.as(staff.id, "select app.case_claim($1, $2)", [caseId, version]);
  await db.as(staff.id, "select app.case_decide($1, 2, $2, false)", [caseId, decision]);
}
/** @param {{ receipt: string, code: string }} ticket */
const state = async (ticket) => (await call("POST /public/reports/state", ticket)).body;

test("ten rejected reports: ten second looks, none for the first reviewer, and the next try is 409", async () => {
  const first = await db.staff("reviewer", "senior");
  const all = [];
  for (let i = 0; i < 10; i++) {
    const report = await reported(i % 2 === 0 ? undefined : await db.person());
    assert.equal((await call(LOOK, report.ticket)).status, 409, "nothing is decided yet");
    await decide(first, report, "no_breach");
    all.push(report);
  }
  for (const { who, ticket } of all) {
    assert.equal((await state(ticket)).secondLook, "possible");
    const mine = `POST /me/reports/${ticket.receipt}/second-look`;
    const ask = () => (who === undefined ? call(LOOK, ticket) : call(mine, {}, who));
    assert.deepEqual([(await ask()).status, (await ask()).status], [201, 409]);
    assert.equal((await call(LOOK, ticket)).status, 409, "the ticket is no third way");
    assert.equal((await state(ticket)).secondLook, "open");
  }
  const cases = all.map((r) => r.caseId).sort();
  const looks = "select case_id, first_by from app.appeals where report_id is not null order by 1";
  assert.deepEqual(
    await db.admin(looks),
    cases.map((id) => ({ case_id: id, first_by: first.id })),
  );
  const list = async (/** @type {{ token: string }} */ who) =>
    rowsOf((await call("GET /staff/appeals", null, who)).body.items).map((a) => a.caseId);
  assert.deepEqual(await list(first), []);
  assert.equal((await call("POST /staff/appeals/next", {}, first)).status, 404);
  assert.deepEqual((await list(await db.staff("reviewer"))).sort(), cases);
});

test("a wrong code and a stranger's try answer as an unknown ticket does", async () => {
  const [who, first] = [await db.person(), await db.staff("reviewer")];
  const report = await reported(who);
  await decide(first, report, "no_breach");
  const { receipt, code } = report.ticket;
  const wrong = await call(LOOK, { receipt, code: "0000000000" });
  const unknown = await call(LOOK, { receipt: "R0000000000000000", code });
  assert.deepEqual([wrong.status, shown(wrong)], [404, shown(unknown)]);
  const mine = `POST /me/reports/${receipt}/second-look`;
  assert.equal((await call(mine, {})).status, 401);
  assert.equal((await call(mine, {}, await db.person())).status, 404);
  assert.equal((await call("POST /me/reports/R0000000000000000/second-look", {}, who)).status, 404);
  assert.equal((await state(report.ticket)).secondLook, "possible");
});

test("the second look finds the breach: the reporter reads the new end; one that finds none stays as it was", async () => {
  const first = await db.staff("reviewer");
  const [right, wrong, gone] = [await reported(), await reported(), await reported()];
  for (const r of [right, wrong]) await decide(first, r, "no_breach");
  await decide(first, gone, "remove");
  assert.equal((await call(LOOK, gone.ticket)).status, 409, "a report that was followed");
  for (const r of [right, wrong]) assert.equal((await call(LOOK, r.ticket)).status, 201);
  const appeals = await db.admin("select id, case_id from app.appeals where outcome is null");
  const of = (/** @type {{ caseId: string }} */ r) =>
    String(appeals.find((a) => a.case_id === r.caseId)?.id);
  await settled(world, of(wrong), { outcome: "upheld" });
  const kept = await state(wrong.ticket);
  assert.deepEqual([kept.state, kept.result, kept.secondLook], ["decided", "kept", "upheld"]);
  const second = await db.staff("senior");
  const won = await call(
    `POST /staff/appeals/${of(right)}/decide`,
    { outcome: "overturned" },
    second,
  );
  assert.equal(won.status, 200);
  assert.equal((await state(right.ticket)).state, "in_review");
  assert.ok((await removed(db, second, String(won.body.caseId))) > 0);
  const end = await state(right.ticket);
  assert.deepEqual([end.state, end.result], ["decided", "removed"]);
  const [row] = await db.admin("select held from app.dramas where id = $1", [right.d.id]);
  assert.equal(row?.held, true);
});
