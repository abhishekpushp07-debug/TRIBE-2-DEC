// VD-707.09: a month of duty is saved whole or not at all: each day has two different reviewers and a person for the night.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { served } from "../../../db/test/safety-api.ts";
import { rowsOf } from "../../../db/test/safety-kit.ts";

const { db, call, close } = await served("duty");
after(close);
const MONTH = "2027-02";
const boss = await db.staff("admin");
const [one, two, three] = [
  (await db.staff("reviewer")).id,
  (await db.staff("senior")).id,
  (await db.staff("reviewer")).id,
];
const month = Array.from({ length: 28 }, (_, i) => ({
  day: `${MONTH}-${String(i + 1).padStart(2, "0")}`,
  reviewers: i % 2 === 0 ? [one, two] : [two, three],
  night: i % 3 === 0 ? three : one,
}));
/** @param {object[]} days @param {import("../../../db/test/safety-kit.ts").Sender} [who] */
const save = (days, who = boss) => call("POST /staff/duty", { month: MONTH, days }, who);
/** @param {string} which @param {import("../../../db/test/safety-kit.ts").Sender} who */
const read = (which, who) => call(`GET /staff/duty?month=${which}`, null, who);
/** The month with another 17th. @param {object} day */
const short = (day) => month.map((d) => (d.day === `${MONTH}-17` ? { ...d, ...day } : d));
const rows = () => db.admin("select from app.duty_days");

test("a month with one short day is refused and the day is named; nothing of it is kept", async () => {
  const viewer = (await db.person()).id;
  const guard = (await db.staff("child_safety")).id;
  const bad = {
    two_reviewers: [{ reviewers: [one] }, { reviewers: [one, one] }, { reviewers: [one, viewer] }],
    night: [{ night: null }, { night: viewer }],
  };
  for (const [code, days] of Object.entries(bad))
    for (const day of days) {
      const { status, body } = await save(short(day));
      assert.deepEqual([status, body.code], [400, "VALIDATION_FAILED"], code);
      assert.deepEqual(body.issues, [{ path: `${MONTH}-17`, code }]);
    }
  const missing = await save(month.filter((d) => d.day !== `${MONTH}-17`));
  assert.deepEqual(missing.body.issues, [{ path: `${MONTH}-17`, code: "missing" }]);
  assert.equal((await save([...month, { ...month[0], day: "2027-03-01" }])).status, 400);
  assert.equal((await rows()).length, 0);
  assert.equal((await save(short({ night: guard }))).status, 200, "the night may be child safety");
});

test("a full month is saved, read by every reviewer and replaced as a whole", async () => {
  const reviewer = { token: (await db.staff("reviewer")).token };
  assert.equal((await save(month, reviewer)).status, 403);
  assert.equal((await save(month, {})).status, 401);
  assert.equal((await save(month)).status, 200);
  const saved = await read(MONTH, reviewer);
  assert.equal(saved.status, 200);
  assert.deepEqual(rowsOf(saved.body.items), month);
  const turned = month.map((d) => ({ ...d, night: two }));
  assert.equal((await save(turned)).status, 200);
  assert.deepEqual(rowsOf((await read(MONTH, reviewer)).body.items), turned);
  assert.equal((await rows()).length, 28);
  assert.deepEqual((await read("2027-03", reviewer)).body.items, []);
  assert.equal((await read("2027-13", reviewer)).status, 400);
});
