// The worker stays alive when PostgreSQL drops its connections, goes away for a while, or starts after it.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import pg from "pg";
import { Outbox } from "../dist/src/outbox.js";
import { gate, lab, pause, startWorker, until } from "../../../db/test/outbox-kit.ts";

/** @type {import("../../../db/test/outbox-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("drops");
});
after(() => db.close());

/** An event the probe consumer skips at once (its note does not exist). @param {string} key */
const waiting = (key) =>
  db.sql("insert into app.outbox_events (topic, op_key) values ('probe.deliver', $1)", [key]);
/** @param {string} key */
const finished = (key) =>
  until(async () => {
    const [row] = await db.sql("select state from app.outbox_events where op_key = $1", [key]);
    return row?.state === "skipped_stale";
  });

test("forty drops at any moment of its transactions do not end it, and it works on", async (t) => {
  const w = startWorker(t, db.url, { OUTBOX_POLL_MS: "1", WORKER_POLL_MS: "1" });
  await waiting("drops:before");
  assert.equal(await finished("drops:before"), true, "it works before the first drop");
  let dropped = 0;
  for (let i = 0; i < 40; i++) {
    const cut = await db.sql(
      "select pg_terminate_backend(pid) from pg_stat_activity where application_name = 'tribe-worker' and datname = current_database()",
    );
    dropped += cut.length;
    await pause(25);
  }
  await waiting("drops:after");
  const worked = await finished("drops:after");
  assert.equal(w.child.exitCode, null, w.out().slice(-600));
  assert.equal(worked, true, "it works after the last drop");
  assert.ok(dropped >= 10, `only ${dropped} connections were dropped`);
  assert.equal(await w.stop(), 0);
});

test("a database that is away while a job is in hand costs that job one lease, not the worker", async (t) => {
  const door = await gate(t, db.url);
  const w = startWorker(t, door.url, { OUTBOX_POLL_MS: "20", WORKER_POLL_MS: "20" });
  for (let i = 0; i < 5; i++) {
    await waiting(`away:${i}:before`);
    await pause(15 * i);
    door.shut();
    await pause(300);
    door.open();
  }
  await waiting("away:after");
  const worked = await finished("away:after");
  assert.equal(w.child.exitCode, null, w.out().slice(-600));
  assert.equal(worked, true);
  assert.equal(await w.stop(), 0);
});

test("a worker that starts before its database waits for it", async (t) => {
  const door = await gate(t, db.url);
  door.shut();
  const w = startWorker(t, door.url, { OUTBOX_POLL_MS: "20", WORKER_POLL_MS: "20" });
  await pause(1500);
  assert.equal(w.child.exitCode, null, w.out().slice(-600));
  door.open();
  await waiting("early:job");
  assert.equal(await finished("early:job"), true);
  assert.equal(await w.stop(), 0);
});

test("connections that fall silent, as when the database's machine is lost, are given up within seconds", async (t) => {
  const door = await gate(t, db.url);
  const w = startWorker(t, door.url, { OUTBOX_POLL_MS: "20", WORKER_POLL_MS: "20" });
  await waiting("silent:before");
  assert.equal(await finished("silent:before"), true);
  door.freeze();
  const begun = performance.now();
  await waiting("silent:after");
  assert.equal(await finished("silent:after"), true, w.out().slice(-600));
  console.log(`worked again ${Math.round(performance.now() - begun)} ms after the silence began`);
});

/** Five open connections with the limits of main.ts. @param {string} url */
async function warm(url) {
  const pool = new pg.Pool({
    connectionString: url,
    max: 5,
    connectionTimeoutMillis: 10_000,
    query_timeout: 35_000,
  });
  /** @type {unknown[]} */
  const lost = [];
  pool.on("connect", (c) => c.on("error", (e) => lost.push(e))).on("error", (e) => lost.push(e));
  await Promise.all(Array.from({ length: 5 }, () => pool.query("select pg_sleep(0.2)")));
  return pool;
}
test("a purge does not wait for four others whose database fell silent while they were in hand", async (t) => {
  const door = await gate(t, db.url);
  const pool = await warm(door.url);
  /** @type {Map<string, number>} */
  const started = new Map();
  const purge = {
    /** @param {{ op_key: string }} job */
    remote: async ({ op_key: key }) => {
      started.set(key, performance.now());
      await pause(key.startsWith("in-hand") ? 1000 : 0);
    },
    apply: () => Promise.resolve(),
  };
  const options = { leaseMs: 30_000, batch: 4, maxAttempts: 5, backoffMs: 1000 };
  const clock = { now: () => new Date() };
  const ob = new Outbox(pool, clock, "w-hand", { "edge.purge": purge }, options);
  await db.sql(
    "insert into app.outbox_events (topic, op_key) select 'edge.purge', 'in-hand:' || n from generate_series(1, 4) n",
  );
  const stop = new AbortController();
  const ended = ob.run(stop.signal, 50, console.log);
  t.after(async () => {
    stop.abort();
    await ended;
    await pool.end();
  });
  assert.equal(await until(() => Promise.resolve(started.size === 4)), true);
  door.freeze();
  const begun = performance.now();
  await db.sql("insert into app.outbox_events (topic, op_key) values ('edge.purge', 'silence:1')");
  await until(() => Promise.resolve(started.has("silence:1")), 15_000);
  const waited = Math.round((started.get("silence:1") ?? Infinity) - begun);
  console.log(`a purge committed at the silence started after ${String(waited)} ms`);
  assert.ok(waited < 10_000, `${String(waited)} ms`);
});

test("a consumer that throws before its remote call begins fails that attempt and leaves no late rejection", async () => {
  /** @type {unknown[]} */
  const late = [];
  /** @param {unknown} e */
  const note = (e) => late.push(e);
  process.on("unhandledRejection", note);
  const handlers = {
    "probe.throws": {
      remote: () => {
        throw new Error("no key");
      },
      apply: () => Promise.resolve(),
    },
  };
  const options = { leaseMs: 1000, batch: 1, maxAttempts: 1, backoffMs: 1, remoteTimeoutMs: 50 };
  const ob = new Outbox(db.pool, { now: () => new Date() }, "w-throws", handlers, options);
  await db.sql("insert into app.outbox_events (topic, op_key) values ('probe.throws', 'throws:1')");
  const job = (await ob.claim(50)).find((j) => j.topic === "probe.throws");
  assert.ok(job);
  assert.equal(await ob.process(job), "dead");
  await pause(150);
  process.off("unhandledRejection", note);
  assert.deepEqual(late, []);
});
