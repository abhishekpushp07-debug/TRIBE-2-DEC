// VD-709.04: ten claims, each with 36 hours that never stop, not for a night and not for a Sunday.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { claim, decide, states } from "../../../db/test/claims-kit.ts";
import { lab } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";

const db = await lab("claimsclock");
after(() => db.close());
const HOUR = 3_600_000;
/** The next Saturday at 23:50 in India. */
function saturday() {
  const now = new Date(Date.now() + 5.5 * HOUR);
  const at = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23, 50);
  return at + ((6 - now.getUTCDay() + 7) % 7) * 24 * HOUR - 5.5 * HOUR;
}
/** The database's clock cannot be moved, so the claim is moved to where the worker's clock will stand. @param {string} id @param {number} at */
const receivedAt = (id, at) =>
  db.admin(
    `update app.cases set opened_at = $2, acknowledge_by = acknowledge_by + ($2 - opened_at), due_at = due_at + ($2 - opened_at)
     where target_id = $1 and due_at - opened_at = interval '36 hours' returning id`,
    [id, new Date(at)],
  );
/** One round of the worker at this moment. @param {number} at */
const round = (at) => shift(db, (at - Date.now()) / (24 * HOUR)).round();
/** @param {string} id */
const alerts = async (id) =>
  (
    await db.admin(
      "select a.kind from app.case_alerts a join app.cases c on c.id = a.case_id where c.target_id = $1 and a.kind in ('half', 'three_quarters', 'last', 'late') order by a.at",
      [id],
    )
  ).map((a) => a.kind);

test("VD-709.04 ten claims on a moved clock, one of a Saturday at 23:50: an alert at 18 and at 27 hours, none before, and every one decided in time", async () => {
  const d = await db.drama(10, 10);
  const start = saturday();
  /** One claim every seven minutes, the first on Saturday night. */
  const claims = [];
  for (const [n, id] of d.episodes.entries()) {
    const receipt = await claim(db, [id]);
    const at = start + n * 7 * 60_000;
    assert.equal((await receivedAt(id, at)).length, 1, "36 hours from its arrival");
    claims.push({ id, at, receipt });
  }
  const MINUTE = 60_000;
  /** @type {[number, string[]][]} */
  const steps = [
    [18 * HOUR - MINUTE, []],
    [18 * HOUR + MINUTE, ["half"]],
    [27 * HOUR - MINUTE, ["half"]],
    [27 * HOUR + MINUTE, ["half", "three_quarters"]],
  ];
  for (const [passed, rung] of steps)
    for (const { id, at } of claims) {
      await round(at + passed);
      assert.deepEqual(await alerts(id), rung, `${passed / HOUR} hours after it came`);
    }
  // The decision is read off the database's own clock, so each claim is moved to where that clock stands in its last ten minutes.
  for (const [n, { id }] of claims.entries()) {
    await receivedAt(id, Date.now() - 36 * HOUR + (n + 1) * MINUTE);
    await decide(db, id, "remove");
  }
  await round(Date.now() + HOUR);
  for (const { id, receipt } of claims) {
    assert.deepEqual(await alerts(id), ["half", "three_quarters"], "none is late");
    assert.deepEqual(await states(db, receipt), ["removed"]);
  }
  const inTime =
    "select count(*) filter (where in_time and decided_at - opened_at between interval '35 hours 49 minutes' and interval '36 hours')::int as n from app.cases where target_id = any ($1)";
  assert.deepEqual(await db.admin(inTime, [d.episodes]), [{ n: 10 }]);
});

test("VD-709.04 a claim that nobody decided in 36 hours rings as late and is counted as late", async () => {
  const d = await db.drama();
  const id = String(d.episodes[0]);
  await claim(db, [id], { mail: "late@example.test" });
  await receivedAt(id, Date.now() - 36 * HOUR - 60_000);
  await round(Date.now());
  assert.ok((await alerts(id)).includes("late"));
  await decide(db, id, "remove");
  const late = "select in_time from app.cases where target_id = $1";
  assert.deepEqual(await db.admin(late, [id]), [{ in_time: false }]);
});
