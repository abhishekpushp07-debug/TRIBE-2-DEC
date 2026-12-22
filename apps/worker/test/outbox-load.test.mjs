// The outbox under a backlog: what a claim reads, what a slow topic holds back, how long an event waits.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Outbox } from "../dist/src/outbox.js";
import { blocksOf, lab } from "../../../db/test/outbox-kit.ts";

/** @type {import("../../../db/test/outbox-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("load");
});
after(() => db.close());
const clock = { now: () => new Date() };
const OPTIONS = { leaseMs: 30_000, batch: 5, maxAttempts: 3, backoffMs: 1000 };
const done = { apply: () => Promise.resolve() };

test("a claim reads the rows it takes, not the rows that wait or are finished", async () => {
  await db.sql(`insert into app.outbox_events (topic, op_key, run_after, state, done_at)
    select 'load.' || n % 3, 'load-job:' || n, now() - random() * interval '1 hour',
      case when n % 2 = 0 then 'done' else 'queued' end, case when n % 2 = 0 then now() end
    from generate_series(1, 120000) n`);
  await db.sql(`insert into app.outbox_events (topic, op_key, state, leased_by, lease_until)
    select 'load.1', 'load-lease:' || n, 'leased', 'w-dead', now() - interval '1 minute' from generate_series(1, 5) n`);
  await db.sql("vacuum (analyze) app.outbox_events");
  const handlers = { "load.0": done, "load.1": done, "load.2": done };
  let taken = 0;
  const blocks = await blocksOf(db, async (pool) => {
    taken = (await new Outbox(pool, clock, "w-load", handlers, OPTIONS).claim()).length;
  });
  assert.ok(taken > 0);
  assert.ok(blocks < 500, `a claim of ${taken} jobs touched ${blocks} blocks`);
});

test("an event whose consumer this worker does not have waits for a worker that has it", async () => {
  await db.sql(
    "insert into app.outbox_events (topic, op_key) values ('load.new', 'load-new:1'), ('load.old', 'load-old:1')",
  );
  const old = new Outbox(db.pool, clock, "w-old", { "load.old": done }, OPTIONS);
  assert.deepEqual(
    (await old.claim()).map((j) => j.topic),
    ["load.old"],
  );
  const [row] = await db.sql(
    "select state, attempts from app.outbox_events where topic = 'load.new'",
  );
  assert.deepEqual(row, { state: "queued", attempts: 0 });
});
