// VD-705: a case near its time wakes a person: one alert at half, one 15 minutes before, one when nobody has it.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { TestClock } from "@tribe/policy";
import { lab } from "../../../db/test/safety-kit.ts";
import { Outbox } from "../dist/src/outbox.js";
import { safetyRound } from "../dist/src/safety/index.js";

/** @type {import("../../../db/test/safety-kit.ts").Lab} */
let db;
/** @type {pg.Pool} */
let pool;
before(async () => {
  db = await lab("alerts");
  pool = new pg.Pool({ connectionString: db.urls.app_worker, max: 3 });
});
after(async () => {
  await pool.end();
  await db.close();
});

test("each alert is written once, at its minute, and names no one", async () => {
  const d = await db.drama();
  const row = {
    receipt: "R0000000000000001",
    key: "key-00000001",
    hash: "a".repeat(64),
    kind: "drama",
    id: d.id,
    category: "intimate_image",
    text: "marker-9",
  };
  await db.as(null, "select app.file_report($1, null, '{}')", [row]);
  const [c] = await db.admin("select id, opened_at from app.cases");
  const clock = new TestClock(String(c?.opened_at));
  const ob = new Outbox(
    pool,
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
    clock.set(new Date(Number(c?.opened_at) + minutes * 60_000 + 500));
    await safetyRound(ob, clock, log);
    await safetyRound(ob, clock, log);
    return (await db.admin("select kind from app.case_alerts order by at, kind")).map(
      (r) => r.kind,
    );
  };
  assert.deepEqual(await at(1), []);
  assert.deepEqual(await at(6), ["unowned"]);
  assert.deepEqual(await at(59), ["unowned"]);
  assert.deepEqual(await at(60), ["unowned", "half"]);
  assert.deepEqual(await at(106), ["unowned", "half", "last"]);
  assert.deepEqual(await at(121), ["unowned", "half", "last", "late"]);
  assert.equal(lines.filter((l) => l.includes("case_alert")).length, 4);
  assert.doesNotMatch(lines.join(), /marker/);
});
