// VD-715.06: whoever is on duty hears of a child within two minutes at any hour, and again every ten until the case is taken.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { lab } from "../../../db/test/safety-kit.ts";
import { shift } from "../../../db/test/safety-worker.ts";

const db = await lab("childalert");
after(() => db.close());
const NIGHT = new Date("2026-12-24T03:00:00+05:30");
/** The last second of this minute after three. @param {number} minute */
const endOf = (minute) => new Date(NIGHT.getTime() + minute * 60_000 + 59_000);

test("a report at 03:00 rings before 03:02, again at 03:12 and at 03:22, and never after it is taken; the line names no detail", async () => {
  const d = await db.drama();
  const words = { text: "marker-text of the report" };
  const { id } = await db.report(d.id, "child_safety", words);
  await db.admin(
    `update app.cases set opened_at = $2, acknowledge_by = $2::timestamptz + interval '24 hours',
       due_at = $2::timestamptz + interval '2 hours' where id = $1`,
    [id, NIGHT],
  );
  const { clock, round } = shift(db);
  /** @type {[string, string][]} */
  const rings = [];
  // The worker looks once a minute, here always just before the next one begins: the latest it can be.
  for (let minute = 0; minute < 45; minute++) {
    clock.set(endOf(minute));
    if (minute === 25) {
      const keeper = await db.staff("child_safety");
      await db.as(keeper.id, "select app.case_claim($1, 1)", [id]);
    }
    for (const line of await round())
      if (line.includes(String(id))) rings.push([clock.now().toISOString(), line]);
  }
  assert.deepEqual(
    rings.map(([at]) => at),
    [endOf(1), endOf(11), endOf(21)].map((t) => t.toISOString()),
  );
  const line = JSON.stringify({ msg: "case_alert", case: id, kind: "unowned", rank: 1 });
  assert.deepEqual([...new Set(rings.map(([, said]) => said))], [line]);
});
