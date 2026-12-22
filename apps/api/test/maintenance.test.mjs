import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate as settle } from "node:timers/promises";

import { startMaintenance } from "../src/maintenance/loop.ts";
const hour = 3_600_000;
const sweep = "select app.sweep_expired_commands() as removed";

/** @typedef {() => Promise<"empty"|"pending"|"retry"|"applied">} Recovery */
/** @param {import("node:test").TestContext} t
 * @param {() => Promise<unknown>} next
 * @param {Recovery[]} [recoveries] */
function start(t, next, recoveries = []) {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: 10_000 });
  /** @type {string[]} */
  const queries = [];
  /** @type {unknown[]} */
  const logs = [];
  const pool = {
    async query(/** @type {string} */ sql) {
      queries.push(sql);
      return { rows: [{ removed: await next() }] };
    },
  };
  const control = startMaintenance(pool, {
    now: () => Date.now(),
    recoveries,
    report: (/** @type {string} */ name, /** @type {unknown} */ fields) =>
      logs.push([name, fields]),
  });
  t.after(() => {
    control.stop();
  });
  /** @param {number} ms */
  async function tick(ms) {
    t.mock.timers.tick(ms);
    await settle();
  }
  return { control, queries, logs, tick };
}

test("L sweep at startup and hourly on the shared pool", async (t) => {
  const { queries, logs, tick, control } = start(t, () => Promise.resolve(0));
  await settle();
  assert.deepEqual(queries, [sweep]);
  assert.deepEqual(logs, []);
  await tick(hour - 1);
  assert.equal(queries.length, 1);
  await tick(1);
  assert.deepEqual(queries, [sweep, sweep]);
  control.stop();
  control.stop();
  await tick(hour);
  assert.equal(queries.length, 2);
});

test("L yield between full batches and report only nonempty counts", async (t) => {
  const batches = [500, 500, 499];
  const { queries, logs, tick } = start(t, () => Promise.resolve(batches.shift()));
  await settle();
  assert.deepEqual(queries, [sweep]);
  await tick(24);
  assert.equal(queries.length, 1);
  await tick(1);
  assert.equal(queries.length, 2);
  await tick(25);
  await tick(25);
  assert.equal(queries.length, 3);
  assert.deepEqual(
    logs,
    [500, 500, 499].map((removed) => ["maintenance_sweep", { removed }]),
  );
});

test("L errors and invalid results never leak or terminate scheduling", async (t) => {
  const values = [new Error("private diagnostics"), -1, 501, "1", 1.5, null, 2];
  const run = () => {
    const value = values.shift();
    return value instanceof Error ? Promise.reject(value) : Promise.resolve(value);
  };
  const { queries, logs, tick } = start(t, run);
  await settle();
  for (let i = 1; i <= 6; i++) {
    await tick(59_999);
    assert.equal(queries.length, i);
    await tick(1);
  }
  assert.equal(queries.length, 7);
  assert.deepEqual(
    logs.slice(0, 6),
    Array.from({ length: 6 }, () => ["maintenance_failed", { task: "sweep" }]),
  );
  assert.deepEqual(logs[6], ["maintenance_sweep", { removed: 2 }]);
});

test("L rotate trusted recoveries independently of failed sweeps", async (t) => {
  /** @type {string[]} */
  const order = [];
  /** @type {Recovery[]} */
  const jobs = [
    () => {
      order.push("first");
      return Promise.reject(new Error("hidden"));
    },
    () => {
      order.push("second");
      return Promise.resolve("pending");
    },
    () => {
      order.push("third");
      return Promise.resolve("retry");
    },
    () => {
      order.push("fourth");
      return Promise.resolve("applied");
    },
  ];
  const { tick, logs, queries } = start(t, () => Promise.reject(new Error("hidden")), jobs);
  jobs.length = 0;
  await settle();
  assert.deepEqual(order, ["first"]);
  await tick(4999);
  assert.equal(order.length, 1);
  for (const ms of [1, 5000, 5000, 5000]) await tick(ms);
  assert.deepEqual(order, ["first", "second", "third", "fourth", "first"]);
  assert.equal(queries.length, 1);
  assert.deepEqual(logs, [
    ["maintenance_failed", { task: "sweep" }],
    ["maintenance_failed", { task: "recover" }],
    ["maintenance_pending", {}],
    ["maintenance_failed", { task: "recover" }],
    ["maintenance_failed", { task: "recover" }],
  ]);
});

test("L a slow operation prevents overlapping work", async (t) => {
  const running = Promise.withResolvers();
  let calls = 0;
  const { queries, tick, control } = start(t, () => Promise.resolve(0), [
    () => {
      calls++;
      return running.promise;
    },
  ]);
  await settle();
  assert.equal(calls, 1);
  assert.ok(control.busy);
  await tick(2 * hour);
  assert.equal(queries.length, 1);
  assert.equal(calls, 1);
  running.resolve("empty");
  await settle();
  assert.equal(control.busy, false);
  await tick(1);
  assert.equal(queries.length, 2);
  assert.equal(calls, 1);
});

test("L stopping while a batch is active skips the next batch and recovery", async (t) => {
  const running = Promise.withResolvers();
  let calls = 0;
  const { queries, tick, control } = start(t, () => running.promise, [
    () => {
      calls++;
      return Promise.resolve("empty");
    },
  ]);
  await settle();
  assert.equal(queries.length, 1);
  assert.ok(control.busy);
  control.stop();
  assert.ok(control.busy);
  running.resolve(500);
  await settle();
  assert.equal(control.busy, false);
  await tick(2 * hour);
  assert.equal(queries.length, 1);
  assert.equal(calls, 0);
});
