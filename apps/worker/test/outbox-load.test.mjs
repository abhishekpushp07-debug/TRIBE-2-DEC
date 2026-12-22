// The outbox under a backlog: what a claim reads, what a slow topic holds back, how long an event waits.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, before, test } from "node:test";
import { Outbox } from "../dist/src/outbox.js";
import { adminClient } from "../../../db/testdb.mjs";
import { blocksOf, lab, pause, until } from "../../../db/test/outbox-kit.ts";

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

test("the metrics read a few rows of a long backlog, count up to a thousand and name the topic that waits longest", async () => {
  await db.sql(
    `insert into app.outbox_events (topic, op_key, state, attempts, run_after) values
      ('load.0', 'load-dead:1', 'dead', 3, now()), ('load.0', 'load-dead:2', 'dead', 3, now()),
      ('load.2', 'load-again:1', 'queued', 1, now() + interval '1 minute'),
      ('load.1', 'load-stuck:1', 'queued', 0, now() - interval '2 hours')`,
  );
  await db.sql("vacuum (analyze) app.outbox_events");
  /** @type {Awaited<ReturnType<Outbox["metrics"]>> | undefined} */
  let seen;
  const blocks = await blocksOf(db, async (pool) => {
    seen = await new Outbox(pool, clock, "w-metrics", {}, OPTIONS).metrics();
  });
  assert.ok(seen);
  const { oldest_queued_age_s: age, waiting, ...rest } = seen;
  assert.deepEqual(rest, {
    queued: 1001,
    leased: 15,
    dead: 2,
    retries: 1,
    oldest_queued_topic: "load.1",
  });
  assert.ok(age >= 7200 && age < 7260, `${age} s`);
  assert.deepEqual(waiting[0], { topic: "load.1", age_s: age });
  assert.ok(blocks < 500, `the metrics touched ${blocks} blocks`);
});

test("an event that came inside this millisecond is due: the clock counts whole ones, the database thousandths", async () => {
  const instant = new Date();
  await db.sql(
    `insert into app.outbox_events (topic, op_key, run_after) values
       ('load.now', 'load-now:1', $1::timestamptz + interval '999 microseconds'),
       ('load.now', 'load-now:2', $1::timestamptz + interval '1 millisecond')`,
    [instant],
  );
  const still = { now: () => instant };
  const worker = new Outbox(db.pool, still, "w-now", { "load.now": done }, OPTIONS);
  assert.deepEqual(
    (await worker.claim()).map((j) => j.op_key),
    ["load-now:1"],
  );
  await db.sql("delete from app.outbox_events where topic = 'load.now'");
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

/** Runs one worker's engine for the length of `work`. @param {Record<string, import("../dist/src/outbox.js").Handler>} handlers @param {() => Promise<void>} work */
async function running(handlers, work) {
  const engine = new Outbox(db.pool, clock, "w-run", handlers, { ...OPTIONS, batch: 4 });
  assert.equal(typeof engine.run, "function", "the engine runs its own loop");
  const stop = new AbortController();
  /** @type {string[]} */
  const trouble = [];
  const ended = engine.run(stop.signal, 100, (msg) => trouble.push(msg));
  try {
    await work();
  } finally {
    stop.abort();
    await ended;
  }
  assert.deepEqual(trouble, []);
}
const SLOW = [
  { where: "in a supplier's hands", slow: { remote: () => pause(3000), ...done } },
  {
    where: "in the database",
    /** @type {{ apply: (c: import("pg").PoolClient) => Promise<void> }} */
    slow: {
      apply: async (c) => {
        await c.query("select pg_sleep(1)");
      },
    },
  },
];
for (const { where, slow } of SLOW)
  test(`10,000 slow jobs wait ${where}: a purge still starts within a second, and only four slow ones run`, async () => {
    await db.sql("delete from app.outbox_events");
    await db.sql(
      "insert into app.outbox_events (topic, op_key) select 'load.slow', 'load-slow:' || n from generate_series(1, 10000) n",
    );
    /** @type {Map<string, number>} */
    const started = new Map();
    const purge = {
      ...done,
      /** @param {{ op_key: string }} job */
      remote: (job) => Promise.resolve(started.set(job.op_key, performance.now())),
    };
    /** @type {number[]} */
    const waits = [];
    let most = 0;
    await running({ "load.slow": slow, "edge.purge": purge }, async () => {
      await pause(500);
      for (let i = 0; i < 20; i++) {
        await db.sql("insert into app.outbox_events (topic, op_key) values ('edge.purge', $1)", [
          `purge:${where}:${i}`,
        ]);
        const committed = performance.now();
        await until(() => Promise.resolve(started.has(`purge:${where}:${i}`)), 5000);
        waits.push((started.get(`purge:${where}:${i}`) ?? Infinity) - committed);
        const [now] = await db.sql(
          "select count(*)::int as n from app.outbox_events where topic = 'load.slow' and state = 'leased'",
        );
        most = Math.max(most, Number(now?.n));
        await pause(Math.random() * 150);
      }
    });
    const sorted = waits.map((ms) => Math.round(ms)).sort((a, b) => a - b);
    console.log(`purge beside 10,000 jobs slow ${where}, ms`, {
      median: sorted[10],
      worst: sorted[19],
      load: loadavg()[0],
    });
    const worst = Number(sorted[19]);
    assert.ok(worst < 1000, `the worst purge waited ${worst} ms`);
    assert.equal(most, 4);
  });

test("a late failure of a job that was taken again, even by the same worker, changes nothing", async () => {
  await db.sql("delete from app.outbox_events");
  await db.sql(
    "insert into app.outbox_events (topic, op_key, run_after) values ('load.late', 'load-late:1', now() - interval '1 second')",
  );
  const engine = new Outbox(db.pool, clock, "w-late", { "load.late": done }, OPTIONS);
  const [first] = await engine.claim();
  assert.ok(first);
  await db.sql("update app.outbox_events set lease_until = now() - interval '1 second'");
  const [second] = await engine.claim();
  assert.equal(second?.attempts, 2);
  assert.equal(await engine.fail(first, "too late"), "lost");
  assert.equal(await engine.process(first), "lost");
  const [row] = await db.sql("select state, attempts, last_error from app.outbox_events");
  assert.deepEqual(row, { state: "leased", attempts: 2, last_error: null });
  assert.equal(await engine.process(second), "done");
});

test("a claim that was given up behind a lock takes nothing: every purge starts when the lock goes, on its first try", async () => {
  await db.sql("delete from app.outbox_events");
  /** @type {number[]} */
  const started = [];
  const purge = {
    ...done,
    remote: () => Promise.resolve(started.push(performance.now())),
  };
  const engine = new Outbox(
    db.pool,
    clock,
    "w-lock",
    { "edge.purge": purge },
    { ...OPTIONS, batch: 4 },
  );
  await db.sql("begin");
  await db.sql("lock table app.outbox_events in share row exclusive mode");
  await db.sql(
    "insert into app.outbox_events (topic, op_key) select 'edge.purge', 'purge-lock:' || n from generate_series(1, 6) n",
  );
  const stop = new AbortController();
  /** @type {string[]} */
  const trouble = [];
  const ended = engine.run(stop.signal, 100, (msg) => trouble.push(msg));
  await pause(7000);
  await db.sql("commit");
  const free = performance.now();
  await until(() => Promise.resolve(started.length >= 6), 10_000);
  const waits = started.map((at) => Math.round(at - free));
  stop.abort();
  await ended;
  assert.deepEqual(trouble, ["outbox_claim_error"], "one claim was given up");
  assert.equal(waits.length, 6, `started after ${waits.join(", ")} ms`);
  assert.ok(Math.max(...waits) < 1000, `started after ${waits.join(", ")} ms`);
  const tries = await db.sql("select distinct attempts from app.outbox_events");
  assert.deepEqual(tries, [{ attempts: 1 }]);
});

test("while an old snapshot is held, ending a job does not read every lease that ended since", async (t) => {
  await db.sql("truncate app.outbox_events");
  await db.sql(`insert into app.outbox_events (topic, op_key, state, done_at)
    select 'load.done', 'load-done:' || n, 'done', now() from generate_series(1, 120000) n`);
  const [here] = await db.sql("select current_database() as name");
  const old = await adminClient(String(here?.name));
  t.after(() => old.end());
  await old.query("begin isolation level repeatable read");
  await old.query("select 1");
  await db.sql(`insert into app.outbox_events (topic, op_key, state, leased_by, lease_until, attempts)
    select 'load.past', 'load-past:' || n, 'leased', 'w-past', now() - random() * interval '1 minute', 1 from generate_series(1, 5000) n`);
  await db.sql(
    "update app.outbox_events set state = 'done', done_at = now(), leased_by = null, lease_until = null where state = 'leased'",
  );
  await db.sql("vacuum (analyze) app.outbox_events");
  await db.sql("insert into app.outbox_events (topic, op_key) values ('load.end', 'load-end:1')");
  const [job] = await new Outbox(db.pool, clock, "w-end", { "load.end": done }, OPTIONS).claim();
  assert.ok(job);
  const blocks = await blocksOf(db, async (pool) => {
    const engine = new Outbox(pool, clock, "w-end", { "load.end": done }, OPTIONS);
    assert.equal(await engine.process(job), "done");
  });
  console.log(`the end of one job touched ${String(blocks)} blocks`);
  assert.ok(blocks < 200, `the end of one job touched ${blocks} blocks`);
});

test("the metrics name every topic that waits, and count a lease that is over as waiting", async () => {
  await db.sql("delete from app.outbox_events");
  await db.sql(`insert into app.outbox_events (topic, op_key, run_after, state, leased_by, lease_until, attempts)
    select 'load.orphan', 'orphan:1', now() - interval '9 days', 'queued', null, null::timestamptz, 0
    union all select 'edge.purge', 'late-purge:' || n, now() - interval '10 minutes', 'queued', null, null, 0 from generate_series(1, 50) n
    union all select 'load.later', 'later-job:1', now() + interval '1 hour', 'queued', null, null, 1
    union all select 'edge.block', 'left-block:' || n, now() - interval '3 hours', 'leased', 'w-gone', now() - interval '2 hours', 1 from generate_series(1, 4) n`);
  const engine = new Outbox(db.pool, clock, "w-metrics", {}, OPTIONS);
  const { waiting, oldest_queued_topic: topic } = await engine.metrics();
  assert.deepEqual(
    waiting.map((w) => [w.topic, Math.floor(w.age_s / 60)]),
    [
      ["load.orphan", 9 * 24 * 60],
      ["edge.block", 120],
      ["edge.purge", 10],
    ],
  );
  assert.equal(topic, "load.orphan");
  await db.sql("delete from app.outbox_events where state = 'queued'");
  const left = await engine.metrics();
  assert.deepEqual([left.leased, left.oldest_queued_topic], [4, "edge.block"]);
  assert.ok(left.oldest_queued_age_s >= 7200);
});
