// VD-705.07: the four times of a closed case, that nobody edits, and the one report that lists what was late.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { lab, removal } from "./safety-kit.ts";
import { shift } from "./safety-worker.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("late");
});
after(() => db.close());

const TIMES =
  "select opened_at, due_at, decide_by, decided_at, proved_at, in_time from app.cases where id = $1";
const EDITS = [
  "opened_at = opened_at - interval '1 hour'",
  "acknowledged_at = now() - interval '1 hour'",
  "due_at = due_at + interval '1 hour'",
  "decide_by = decide_by + interval '1 hour'",
  "decided_at = now() - interval '1 hour'",
  "in_time = not in_time",
  "decision = 'no_breach'",
  "proved_at = now() + interval '1 hour'",
];
/** Whether this login changed a case. @param {(sql: string, args: unknown[]) => Promise<import("./safety-kit.ts").Row[]>} run @param {string} sql @param {string} id */
async function changed(run, sql, id) {
  try {
    return (await run(`${sql} where id = $1 returning id`, [id])).length > 0;
  } catch (e) {
    assert.ok(
      e instanceof pg.DatabaseError && ["42501", "TS004"].includes(String(e.code)),
      String(e),
    );
    return false;
  }
}

/** The edge has nothing of this drama any more, and the worker looks again. @param {string} drama */
async function purged(drama) {
  const done = await db.admin(
    "update app.outbox_events set state = 'done', done_at = now() where topic = 'edge.purge' and subject_id = $1 returning id",
    [drama],
  );
  assert.ok(done.length > 0, "the removal asks the edge for a purge");
  await shift(db).round();
}

test("a decided case shows when it came, was due, was decided and was proved, and no login edits or deletes it", async () => {
  const { d, caseId, staff } = await removal(db);
  await purged(d.id);
  const [was] = await db.admin(TIMES, [caseId]);
  assert.equal(was?.in_time, true);
  assert.equal(Number(was.decide_by), Number(was.opened_at) + 36 * 3_600_000);
  assert.ok(Number(was.proved_at) >= Number(was.decided_at));

  const desk = await db.staff("reviewer", "senior", "child_safety", "admin");
  const migrator = new pg.Client({ connectionString: db.urls.migrator });
  await migrator.connect();
  /** @type {Record<string, (sql: string, args: unknown[]) => Promise<import("./safety-kit.ts").Row[]>>} */
  const logins = {
    guest: (sql, args) => db.as(null, sql, args),
    creator: (sql, args) => db.as(d.owner, sql, args),
    "who decided": (sql, args) => db.as(staff.id, sql, args),
    "every role": (sql, args) => db.as(desk.id, sql, args),
    worker: db.worker,
    migrator: async (sql, args) => (await migrator.query(sql, args)).rows,
    administrator: db.admin,
  };
  try {
    for (const [name, run] of Object.entries(logins)) {
      for (const edit of EDITS)
        assert.equal(
          await changed(run, `update app.cases set ${edit}`, caseId),
          false,
          `${name}: ${edit}`,
        );
      assert.equal(await changed(run, "delete from app.cases", caseId), false, `${name} deletes`);
    }
  } finally {
    await migrator.end();
  }
  assert.deepEqual(await db.admin(TIMES, [caseId]), [was]);
});

test("an appeal gives the case a new date and leaves the four times of the decision", async () => {
  const { d, caseId } = await removal(db);
  await purged(d.id);
  const [was] = await db.admin(TIMES, [caseId]);
  const [n] = await db.as(d.owner, "select id from app.notices where kind = 'removed'");
  await db.as(d.owner, "select app.appeal($1, 'please look again')", [n?.id]);
  const [now] = await db.admin(TIMES, [caseId]);
  assert.ok(Number(now?.due_at) > Number(was?.due_at), "seven days for the appeal");
  assert.deepEqual({ ...now, due_at: 0 }, { ...was, due_at: 0 });
});

test("a removal is proved when the last purge of its drama is done, and not before", async () => {
  const { d, caseId } = await removal(db);
  await shift(db).round();
  assert.equal((await db.admin(TIMES, [caseId]))[0]?.proved_at, null);
  await purged(d.id);
  assert.notEqual((await db.admin(TIMES, [caseId]))[0]?.proved_at, null);
});

// 200 cases of one month, all decided or open: opened by the hour, each kind due after its own time.
const SEED = `insert into app.cases (target_kind, target_id, category, clock_version, rank, sealed, state, opened_at, acknowledge_by, due_at, acknowledged_at)
  select 'account', gen_random_uuid(), l.category, 1, l.rank, false, 'acknowledged', t.at, t.at + interval '24 hours', t.at + l.decide_in, t.at + interval '1 minute'
    from generate_series(1, 200) n join lateral (select category, rank, decide_in from app.clocks where version = 1 and not sealed order by category offset n % 17 limit 1) l on true
    cross join lateral (select timestamptz '2026-11-01 00:00+05:30' + n * interval '3 hours' as at) t returning id`;
const BY_HAND = `select id from app.cases where opened_at >= '2026-11-01 00:00+05:30' and opened_at < '2026-12-01 00:00+05:30'
  and (decided_at > due_at or (decided_at is null and due_at < now()) or proved_at > due_at) order by id`;
test("200 cases of a month with 13 late ones: the report names the same 13 as a query by hand", async () => {
  const ids = (await db.admin(SEED)).map((r) => String(r.id));
  assert.equal(ids.length, 200);
  /** Decided and proved so many minutes before or after it was due. @param {string[]} some @param {number} decided @param {number} proved */
  const end = (some, decided, proved) =>
    db
      .admin(
        `with x as (update app.cases set state = 'decided', decision = 'remove', decided_at = due_at + $2 * interval '1 minute', in_time = $2 <= 0 where id = any ($1) returning id)
       select id from x`,
        [some, decided],
      )
      .then(() =>
        db.admin(
          "update app.cases set proved_at = due_at + $2 * interval '1 minute' where id = any ($1)",
          [some, proved],
        ),
      );
  await end(ids.slice(0, 187), -30, -1); // in time, the last one with one minute left
  await end(ids.slice(187, 194), 1, 2); // seven decided too late
  await end(ids.slice(194, 197), -5, 10); // three decided in time and still at the edge after it
  // and three that nobody decided
  const byHand = (await db.admin(BY_HAND)).map((r) => String(r.id));
  assert.deepEqual(byHand, ids.slice(187).sort());
  const boss = await db.staff("senior");
  const [row] = await db.as(boss.id, "select app.monthly_report('2026-11-01') as report");
  /** @type {{ late: { id: string, openedAt: string, dueAt: string, decidedAt: string | null, provedAt: string | null }[], cases: { opened: number, late: number }[] }} */
  const report = JSON.parse(JSON.stringify(row?.report));
  assert.deepEqual(report.late.map((c) => c.id).sort(), byHand);
  assert.equal(report.late.length, 13);
  const sum = (/** @type {"opened" | "late"} */ name) =>
    report.cases.reduce((n, c) => n + c[name], 0);
  assert.deepEqual([sum("opened"), sum("late")], [200, 13]);
  assert.ok(report.late.every((c) => c.openedAt < c.dueAt));
});
