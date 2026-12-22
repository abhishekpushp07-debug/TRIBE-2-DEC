// VD-705: a case nobody takes wakes a person: at 5 minutes, half, three quarters and 15 minutes before its end.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { TestClock } from "@tribe/policy";
import { lab } from "../../../db/test/safety-kit.ts";
import { Outbox } from "../dist/src/outbox.js";
import { watchCases } from "../dist/src/safety/alerts.js";
import { safetyRound } from "../dist/src/safety/index.js";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("alerts");
});
after(() => db.close());

/** A worker of its own whose clock stands `minutes` after the case came in. @param {import("../../../db/test/safety-kit.ts").Row} c */
function watcher(c) {
  const clock = new TestClock(String(c.opened_at));
  const ob = new Outbox(
    db.workers,
    clock,
    "w-alerts",
    {},
    { leaseMs: 1000, batch: 1, maxAttempts: 1, backoffMs: 1 },
  );
  /** @type {string[]} */
  const lines = [];
  /** @param {string} msg @param {object} fields */
  const log = (msg, fields) => lines.push(JSON.stringify({ msg, ...fields }));
  /** @param {number} minutes */
  const at = async (minutes) => {
    clock.set(new Date(Number(c.opened_at) + minutes * 60_000 + 500));
    await watchCases(ob, clock, { log });
    await watchCases(ob, clock, { log });
    await safetyRound(ob, clock, { log });
    const sql = "select kind, n from app.case_alerts where case_id = $1 order by at, kind, n";
    const rows = await db.admin(sql, [c.id]);
    return rows.map((r) => String(r.kind) + (Number(r.n) > 0 ? String(r.n) : ""));
  };
  return { at, lines };
}

test("a two-hour case nobody takes: 5 minutes, half, three quarters, the last quarter hour, once each", async () => {
  const c = await db.report((await db.drama()).id, "intimate_image", { text: "marker-9" });
  const { at, lines } = watcher(c);
  assert.deepEqual(await at(4), []);
  assert.deepEqual(await at(6), ["unowned"]);
  assert.deepEqual(await at(59), ["unowned"]);
  assert.deepEqual(await at(60), ["unowned", "half"]);
  assert.deepEqual(await at(90), ["unowned", "half", "three_quarters"]);
  assert.deepEqual(await at(106), ["unowned", "half", "three_quarters", "last"]);
  assert.deepEqual(await at(121), ["unowned", "half", "three_quarters", "last", "late"]);
  assert.equal(lines.filter((l) => l.includes("case_alert")).length, 5);
  assert.doesNotMatch(lines.join(), /marker/);
});

test("a case somebody took stays quiet until its last quarter hour", async () => {
  const [c, staff] = [
    await db.report((await db.drama()).id, "impersonation"),
    await db.staff("reviewer"),
  ];
  await db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
  const { at } = watcher(c);
  assert.deepEqual(await at(100), []);
  assert.deepEqual(await at(106), ["last"]);
});

test("child safety rings within 2 minutes and every 10 minutes until somebody takes it", async () => {
  const [c, staff] = [
    await db.report((await db.drama()).id, "child_safety", { text: "marker-9" }),
    await db.staff("child_safety"),
  ];
  const { at, lines } = watcher(c);
  assert.deepEqual(await at(1.5), ["unowned"]);
  assert.deepEqual(await at(12), ["unowned", "unowned1"]);
  assert.deepEqual(await at(22), ["unowned", "unowned1", "unowned2"]);
  await db.as(staff.id, "select app.case_claim($1, $2)", [c.id, c.version]);
  assert.deepEqual(await at(40), ["unowned", "unowned1", "unowned2"]);
  const mine = lines.filter((l) => l.includes(String(c.id)));
  assert.equal(mine.length, 3);
  assert.doesNotMatch(mine.join(), /child|marker/, "an alert names a case and no detail");
});

test("a case counts people, not reports, and the worker does the counting", async () => {
  const [d, a] = [await db.drama(), await db.person()];
  const c = await db.report(d.id, "spam", { who: a.id });
  await db.report(d.id, "spam", { who: a.id });
  await db.report(d.id, "spam");
  await watcher(c).at(0);
  const rows = await db.admin("select reports, version from app.cases where id = $1", [c.id]);
  assert.deepEqual(rows, [{ reports: 2, version: 1 }]);
});

test("a removal that waits for a second yes rings once", async () => {
  const c = await db.report((await db.drama()).id, "spam");
  await db.admin("update app.cases set second_by = $2 where id = $1", [
    c.id,
    (await db.person()).id,
  ]);
  const { at } = watcher(c);
  assert.deepEqual(await at(1), ["second"]);
  assert.deepEqual(await at(2), ["second"]);
});
