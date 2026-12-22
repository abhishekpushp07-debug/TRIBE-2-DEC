// VD-705.01, VD-705.02: one dated table of the legal clocks, on a clock of the database that the test moves.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { databaseClock, inIndia } from "./safety-clock.ts";
import { lab, ops } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
/** @type {import("./safety-clock.ts").DatabaseClock} */
let clock;
before(async () => {
  db = await lab("clocks");
  clock = await databaseClock(db);
});
after(() => db.close());

const INDIA = "to_char($at at time zone 'Asia/Kolkata', 'YYYY-MM-DD HH24:MI:SS')";
/** A case of this kind, received at this moment: as a report, or by staff where no public report may name the kind.
 * @param {string} kind @param {string} received */
async function receive(kind, received) {
  await clock.stop(inIndia(received));
  const { id } = await db.drama();
  const [open] = await db.admin(
    "select open_to_all as yes from app.clocks where category = $1 limit 1",
    [kind],
  );
  if (open?.yes === true) await db.report(id, kind);
  else
    await db.as((await db.staff("reviewer")).id, "select app.case_open('drama', $1, $2)", [
      id,
      kind,
    ]);
  const [c] = await db.admin(
    `select id, clock_version as version, ${INDIA.replace("$at", "due_at")} as due, ${INDIA.replace("$at", "acknowledge_by")} as acknowledge
       from app.cases where target_id = $1`,
    [id],
  );
  return c;
}

const RECEIVED = ["2027-01-15 23:58", "2027-01-31 23:58", "2027-02-28 23:58"];
/** Written by hand from the law list, in India time. */
const ACKNOWLEDGE = ["2027-01-16 23:58:00", "2027-02-01 23:58:00", "2027-03-01 23:58:00"];
const TWO_HOURS = ["2027-01-16 01:58:00", "2027-02-01 01:58:00", "2027-03-01 01:58:00"];
const THREE_HOURS = ["2027-01-16 02:58:00", "2027-02-01 02:58:00", "2027-03-01 02:58:00"];
const DAY_AND_A_HALF = ["2027-01-17 11:58:00", "2027-02-02 11:58:00", "2027-03-02 11:58:00"];
const SEVEN_DAYS = ["2027-01-22 23:58:00", "2027-02-07 23:58:00", "2027-03-07 23:58:00"];
const THREE_WEEKS = ["2027-02-05 23:58:00", "2027-02-21 23:58:00", "2027-03-21 23:58:00"];
const DUE = {
  child_safety: TWO_HOURS,
  intimate_image: TWO_HOURS,
  impersonation: TWO_HOURS,
  court_order: THREE_HOURS,
  violence: DAY_AND_A_HALF,
  copyright: DAY_AND_A_HALF,
  spam: SEVEN_DAYS,
  channel_end: SEVEN_DAYS,
  delete_account: SEVEN_DAYS,
  copyright_return: THREE_WEEKS,
};

test("ten kinds received at 23:58, also on 31 January and 28 February: 30 due times as in the table made by hand", async () => {
  let seen = 0;
  for (const [i, received] of RECEIVED.entries())
    for (const [kind, due] of Object.entries(DUE)) {
      const c = await receive(kind, received);
      assert.deepEqual(
        [c?.due, c?.acknowledge],
        [due[i], ACKNOWLEDGE[i]],
        `${kind}, received ${received}`,
      );
      seen++;
    }
  assert.equal(seen, 30);
});

test("24 h instead of 36 h from 1 March: 28 February 23:59 keeps 36 h, 1 March 00:00 gets 24 h, and no old row changes", async () => {
  await clock.stop(inIndia("2027-02-20 12:00"));
  const kept = await receive("copyright", "2027-02-20 12:00");
  const law = ["change-clock", "copyright", "--hours", "24", "--by", "operator.one"];
  const source = ["--reason", "a rule for this test, in force on 1 March 2027"];
  await assert.rejects(ops(db, ...law, "--from", "2027-02-20", ...source), "a day that has begun");
  const made = await ops(db, ...law, "--from", "2027-03-01", ...source);
  assert.deepEqual(JSON.parse(made), { category: "copyright", version: 2 });

  const last = await receive("copyright", "2027-02-28 23:59");
  assert.deepEqual([last?.version, last?.due], [1, "2027-03-02 11:59:00"]);
  const first = await receive("copyright", "2027-03-01 00:00");
  assert.deepEqual([first?.version, first?.due], [2, "2027-03-02 00:00:00"]);
  const other = await receive("violence", "2027-03-01 00:00");
  assert.deepEqual([other?.version, other?.due], [1, "2027-03-02 12:00:00"], "another kind");
  const old = `select clock_version as version, ${INDIA.replace("$at", "due_at")} as due from app.cases where id = $1`;
  assert.deepEqual(await db.admin(old, [kept?.id]), [{ version: 1, due: "2027-02-22 00:00:00" }]);
});

test("a row of the table is neither changed nor deleted, whoever tries", async () => {
  const rows =
    "select category, version, from_day, decide_in, source from app.clocks order by 1, 2";
  const before = await db.admin(rows);
  const staff = await db.staff("senior", "admin", "child_safety");
  const migrator = new pg.Client({ connectionString: db.urls.migrator });
  await migrator.connect();
  try {
    for (const sql of [
      "update app.clocks set decide_in = '1 day'",
      "update app.clocks set from_day = '2027-01-01' where version = 1",
      "delete from app.clocks where category = 'spam'",
    ]) {
      await assert.rejects(db.as(null, sql), { code: "42501" }, sql);
      await assert.rejects(db.as(staff.id, sql), { code: "42501" }, sql);
      await assert.rejects(db.worker(sql), { code: "42501" }, sql);
      await assert.rejects(db.admin(sql), { code: "TS004" }, sql);
      assert.equal((await migrator.query(sql)).rowCount, 0, "the migrator's login finds no row");
    }
  } finally {
    await migrator.end();
  }
  assert.deepEqual(await db.admin(rows), before);
});
