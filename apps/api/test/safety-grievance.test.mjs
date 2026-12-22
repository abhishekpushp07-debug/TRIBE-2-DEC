// VD-724: the officer the law asks for is found by anybody, also when the database is dead; the monthly report counts itself.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";
import { removal } from "../../../db/test/safety-kit.ts";

const OFFICER = {
  GRIEVANCE_NAME: "Test Officer",
  GRIEVANCE_EMAIL: "officer@example.invalid",
  GRIEVANCE_PHONE: "000",
  GRIEVANCE_ADDRESS: "Test Street",
};
const { db, call, close } = await served("grievance", OFFICER);
after(close);

test("name, ways to write and the two times stand there for everybody, with the database dead too", async () => {
  const { status, body } = await call("GET /public/grievance");
  assert.equal(status, 200);
  assert.deepEqual(
    [body.name, body.email, body.acknowledgeHours, body.decideDays],
    ["Test Officer", "officer@example.invalid", 24, 7],
  );
  const dead = await served("grievancedead", OFFICER);
  await dead.db.close();
  const page = await dead.call("GET /public/grievance");
  const report = await dead.call("POST /public/reports", {
    kind: "service",
    category: "other",
    text: "x",
  });
  await dead.api.stop();
  assert.deepEqual([page.status, page.body], [200, body]);
  assert.ok(report.status >= 500, "a complaint that cannot be saved gets no ticket");
  assert.equal(report.body.receipt, undefined);
});

test("the month's report counts reports, decisions, late ones and orders, for seniors and admins", async () => {
  await removal(db);
  const late = await removal(db);
  await db.admin("update app.cases set in_time = false where id = $1", [late.caseId]);
  const month = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
  }).format(new Date());
  const path = `GET /staff/monthly-report?month=${month}`;
  assert.equal((await call(path)).status, 401);
  assert.equal((await call(path, null, await db.staff("reviewer"))).status, 403);
  const { status, body } = await call(path, null, await db.staff("senior"));
  assert.equal(status, 200);
  assert.equal(body.reports, 2);
  assert.deepEqual(body.cases, [
    { category: "violence", opened: 2, decided: 2, removed: 2, labelled: 0, late: 1 },
  ]);
  assert.match(JSON.stringify(body.late), new RegExp(late.caseId));
  assert.equal(
    (await call("GET /staff/monthly-report?month=x", null, await db.staff("senior"))).status,
    400,
  );
});
