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
  const slow = await db.drama();
  const { id: open } = await db.report(slow.id, "violence");
  await db.admin("update app.cases set due_at = now() - interval '1 minute' where id = $1", [open]);
  const late = await removal(db, { drama: slow });
  const order = { kind: "channel", id: late.d.channel, receivedAt: new Date() };
  await db.as((await db.staff("senior")).id, "select * from app.order_enter($1)", [order]);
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
  assert.equal(body.reports, 3);
  assert.equal(body.orders, 1);
  assert.deepEqual(body.cases, [
    { category: "court_order", opened: 1, decided: 0, removed: 0, labelled: 0, late: 0 },
    { category: "violence", opened: 2, decided: 2, removed: 2, labelled: 0, late: 1 },
  ]);
  const same = await call(path, null, await db.staff("admin"));
  assert.deepEqual([same.status, same.body], [200, body], "an admin reads the same");
  assert.match(JSON.stringify(body.late), new RegExp(late.caseId));
  assert.equal(
    (await call("GET /staff/monthly-report?month=x", null, await db.staff("senior"))).status,
    400,
  );
});
