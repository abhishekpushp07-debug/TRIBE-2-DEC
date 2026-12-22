// Finished events leave the outbox after a week. Nothing else ever does.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Outbox } from "../dist/src/outbox.js";
import { lab, startWorker, until } from "../../../db/test/outbox-kit.ts";

/** @type {import("../../../db/test/outbox-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("sweep");
});
after(() => db.close());
const OPTIONS = { leaseMs: 30_000, batch: 5, maxAttempts: 3, backoffMs: 1000 };
const engine = () => new Outbox(db.pool, { now: () => new Date() }, "w-sweep", {}, OPTIONS);

/** One event of each state, `days` old. @param {number} days */
const seed = (days) =>
  db.sql(
    `insert into app.outbox_events (topic, op_key, state, done_at, created_at, run_after, leased_by, lease_until)
     select 'sweep.' || s, 'sweep:' || s || ':' || $1, s, case when s in ('done', 'skipped_stale') then at end, at, at,
       case when s = 'leased' then 'w-gone' end, case when s = 'leased' then at end
     from unnest(array['queued', 'leased', 'done', 'skipped_stale', 'dead']) s, (select now() - $1 * interval '1 day' as at) t`,
    [days],
  );
/** One sweep; on a crowded machine the database may end it after its 40 ms, then it is tried again. @param {number} n @returns {Promise<number>} */
async function swept(n) {
  try {
    return await engine().sweep(n);
  } catch (e) {
    if (!(e instanceof Error && "code" in e && e.code === "57014")) throw e;
    return swept(n);
  }
}
const left = async () =>
  (await db.sql("select op_key from app.outbox_events where topic like 'sweep.%' order by 1")).map(
    (r) => r.op_key,
  );
const KEPT = [
  "sweep:dead:6",
  "sweep:dead:8",
  "sweep:done:6",
  "sweep:leased:6",
  "sweep:leased:8",
  "sweep:queued:6",
  "sweep:queued:8",
  "sweep:skipped_stale:6",
];

test("a sweep takes finished events older than a week, a batch at a time, and nothing else", async () => {
  await seed(8);
  await seed(6);
  assert.equal(typeof engine().sweep, "function", "the outbox has a sweep");
  assert.equal(await swept(1), 1);
  assert.equal(await swept(10), 1);
  assert.equal(await swept(10), 0);
  assert.deepEqual(await left(), KEPT);
});

test("the database itself refuses any other deletion, also to the worker's own login", async () => {
  const gone = await engine().tx("sweep", (c) => c.query("delete from app.outbox_events"));
  assert.equal(gone.rowCount, 0);
  assert.deepEqual(await left(), KEPT);
  await assert.rejects(db.user.query("delete from app.outbox_events"), { code: "42501" });
});

test("a running worker sweeps by itself", async (t) => {
  await db.sql("delete from app.outbox_events");
  await seed(9);
  const w = startWorker(t, db.url);
  assert.equal(await until(async () => (await left()).length === 3), true, w.out().slice(-600));
  assert.equal(await w.stop(), 0);
});

test("a deletion that is slow gives way instead of holding its rows", async () => {
  await db.sql("delete from app.outbox_events");
  await seed(8);
  await db.sql(`create function app.slow_delete() returns trigger language plpgsql as
    $$ begin perform pg_sleep(0.3); return old; end $$`);
  await db.sql(
    "create trigger slow_delete before delete on app.outbox_events for each row execute function app.slow_delete()",
  );
  await assert.rejects(engine().sweep(10), { code: "57014" });
  assert.equal((await left()).length, 5);
  await db.sql("drop trigger slow_delete on app.outbox_events");
  assert.equal(await swept(10), 2);
});
