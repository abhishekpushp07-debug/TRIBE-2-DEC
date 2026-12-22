// VD-701, VD-705, VD-723: the database side of a report: clocks, limits that hold across processes, closed tables.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { lab } from "./safety-kit.ts";

/** @type {import("./safety-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("safety1");
  assert.equal(await db.has("app.reports"), true, "the reports table exists");
});
after(() => db.close());

test("the clocks are dated rows with a source: 2 h, 3 h, 36 h, 7 and 21 days, acknowledged in 24 h", async () => {
  const rows = await db.as(
    null,
    "select category, extract(epoch from decide_in)::int / 3600 as h, extract(epoch from acknowledge_in)::int / 3600 as ack, source <> '' as sourced from app.clocks order by 1",
  );
  /** @param {string} c */
  const hours = (c) => rows.find((r) => r.category === c)?.h;
  const named = [
    "child_safety",
    "intimate_image",
    "impersonation",
    "court_order",
    "copyright",
    "spam",
    "copyright_return",
  ];
  assert.deepEqual(named.map(hours), [2, 2, 2, 3, 36, 168, 504]);
  assert.ok(rows.every((r) => r.ack === 24 && r.sourced === true));
});

test("a new version counts from its own day, and an old case keeps the clock it started with", async () => {
  const open = async () => (await db.report((await db.drama()).id, "copyright")).id;
  const before = await open();
  await db.admin(
    "insert into app.clocks (category, version, from_day, decide_in, rank, source) select category, 2, current_date + 2, '1 day', rank, 'test' from app.clocks where category = 'copyright'",
  );
  const between = await open();
  await db.admin(
    "update app.clocks set from_day = current_date where category = 'copyright' and version = 2",
  );
  const rows = await db.admin(
    "select clock_version as v, extract(epoch from due_at - opened_at)::int / 3600 as h from app.cases where id = any ($1) order by opened_at",
    [[before, between, await open()]],
  );
  assert.deepEqual(rows, [
    { v: 1, h: 36 },
    { v: 1, h: 36 },
    { v: 2, h: 24 },
  ]);
  const change = "update app.clocks set decide_in = '1 day'";
  await assert.rejects(db.as(null, change), { code: "42501" });
  await assert.rejects(db.worker(change), { code: "42501" });
});

test("one limit for all processes: 30 callers at once get exactly the allowed number", async () => {
  await db.admin(
    "insert into app.velocity_rules (action, scope, every, most) values ('test', 'viewer', '1 hour', 10)",
  );
  const got = await Promise.all(
    Array.from({ length: 30 }, () =>
      db.as(null, "select app.velocity('test', '{\"viewer\": \"a\"}') as wait"),
    ),
  );
  assert.equal(got.filter((r) => r[0]?.wait === 0).length, 10);
  assert.ok(got.every((r) => Number(r[0]?.wait) <= 3600));
  assert.equal(
    (await db.as(null, "select app.velocity('test', '{\"viewer\": \"b\"}') as wait"))[0]?.wait,
    0,
  );
});

test("the API's login reads no report, no case and no limit but its own", async () => {
  const [d, a, b] = [await db.drama(), await db.person(), await db.person()];
  const filed = {
    receipt: "R0000000000000001",
    key: "key-00000001",
    hash: "a".repeat(64),
    kind: "drama",
    id: d.id,
    category: "spam",
    text: "x",
  };
  const [r] = await db.as(a.id, "select * from app.file_report($1, null, '{}')", [filed]);
  assert.equal(r?.outcome, "filed");
  assert.equal((await db.as(a.id, "select receipt from app.reports")).length, 1);
  assert.equal((await db.as(b.id, "select receipt from app.reports")).length, 0);
  assert.equal((await db.as(null, "select receipt from app.reports")).length, 0);
  assert.equal((await db.as(a.id, "select id from app.cases")).length, 0);
  await assert.rejects(db.as(a.id, "select contact from app.reports"), { code: "42501" });
  await assert.rejects(
    db.as(a.id, "insert into app.reports (receipt) values ('R0000000000000002')"),
    { code: "42501" },
  );
  await assert.rejects(db.as(a.id, "select * from app.velocity_counts"), { code: "42501" });
});

test("the sealed files open with a case number for its own staff, and each look is written down", async () => {
  const [d, staff, child] = [
    await db.drama(),
    await db.staff("reviewer"),
    await db.staff("child_safety"),
  ];
  const c = await db.report(d.id, "violence");
  const files = "select * from app.case_files($1)";
  assert.equal((await db.as(staff.id, files, [c.id])).length, 6);
  for (const p of [child.id, d.owner, (await db.person()).id])
    await assert.rejects(db.as(p, files, [c.id]), { code: "TS001" });
  await assert.rejects(db.as(staff.id, files, [randomUUID()]), { code: "TS001" });
  const looks = await db.admin(
    "select staff_id from app.staff_log where act = 'case.files' and case_id = $1",
    [c.id],
  );
  assert.deepEqual(looks, [{ staff_id: staff.id }]);
});
