// VD-703, VD-704 through the API: lifting, legal holds and sealed files are for the right staff alone.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";

const { db, call, close } = await served("restrict");
after(close);

test("from a report to a removal to a lift, each step by the staff it belongs to", async () => {
  const [d, reviewer, senior] = [
    await db.drama(),
    await db.staff("reviewer"),
    await db.staff("senior"),
  ];
  await call("POST /public/reports", { kind: "drama", id: d.id, category: "copyright" });
  const [c] = await db.admin("select id from app.cases where target_id = $1", [d.id]);
  const id = String(c?.id);
  await call(`POST /staff/cases/${id}/claim`, { version: 1 }, reviewer);
  assert.equal((await call(`GET /staff/cases/${id}/files`, null, reviewer)).status, 200);
  assert.equal((await call(`GET /staff/cases/${id}/files`)).status, 401);
  assert.equal((await call(`GET /staff/cases/${id}/files`, null, await db.person())).status, 404);
  const decided = await call(
    `POST /staff/cases/${id}/decide`,
    { version: 2, decision: "remove" },
    reviewer,
  );
  assert.deepEqual(decided.body, { version: 3, waits: false });
  const [r] = await db.admin("select id from app.restrictions where case_id = $1", [id]);
  const lift = `POST /staff/restrictions/${String(r?.id)}/lift`;
  assert.equal((await call(lift, { why: "COURT_ORDER" })).status, 401);
  assert.equal((await call(lift, { why: "COURT_ORDER" }, await db.person())).status, 404);
  assert.equal((await call(lift, { why: "COURT_ORDER" }, reviewer)).status, 403);
  assert.equal((await call(lift, { why: "COURT_ORDER" }, senior)).status, 200);
  assert.equal((await call(lift, { why: "COURT_ORDER" }, senior)).status, 409);
});

test("a legal hold is set and ended by an admin, and its reason stays out of the audit log", async () => {
  const [d, admin, reviewer] = [
    await db.drama(),
    await db.staff("admin"),
    await db.staff("reviewer"),
  ];
  const body = { kind: "drama", id: d.id, reason: "marker-court-88", reviewOn: "2099-01-01" };
  assert.equal((await call("POST /staff/legal-holds", body)).status, 401);
  assert.equal((await call("POST /staff/legal-holds", body, reviewer)).status, 403);
  const made = await call("POST /staff/legal-holds", body, admin);
  assert.equal(made.status, 201);
  assert.equal(
    (await call(`DELETE /staff/legal-holds/${String(made.body.id)}`, null, reviewer)).status,
    403,
  );
  assert.equal(
    (await call(`DELETE /staff/legal-holds/${String(made.body.id)}`, null, admin)).status,
    200,
  );
  const rows = await db.admin(
    "select act, reason from app.staff_log where subject = $1 and not refused order by at, id",
    [made.body.id],
  );
  assert.deepEqual(
    rows.map((r) => r.act),
    ["legal_hold.set", "legal_hold.end"],
  );
  assert.doesNotMatch(JSON.stringify(rows), /marker/);
});
