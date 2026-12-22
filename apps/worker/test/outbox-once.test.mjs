// One job, one effect at the supplier: a worker that stood still, one that was killed, and a person's replay.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { Outbox } from "../dist/src/outbox.js";
import { lab, pause } from "../../../db/test/outbox-kit.ts";

/** @type {import("../../../db/test/outbox-kit.ts").Lab} */
let db;
before(async () => {
  db = await lab("once");
});
after(() => db.close());
const OPTIONS = { leaseMs: 30_000, batch: 5, maxAttempts: 5, backoffMs: 1 };
/** @param {string} name @param {import("../dist/src/outbox.js").Handler} consumer @param {Partial<typeof OPTIONS>} [more] */
const engine = (name, consumer, more = {}) =>
  new Outbox(
    db.pool,
    { now: () => new Date() },
    name,
    { "once.call": consumer },
    { ...OPTIONS, ...more },
  );
/** The next job, as its worker claims it. @param {Outbox} by */
async function taken(by) {
  const [job] = await by.claim();
  assert.ok(job, "a job is waiting");
  return job;
}
/** @param {string} key */
const waiting = (key) =>
  db.sql("insert into app.outbox_events (topic, op_key) values ('once.call', $1)", [key]);
const nothing = () => Promise.resolve();

test("a worker whose lease ran out before its remote call makes no call", async () => {
  await waiting("once:still");
  /** @type {string[]} */
  const calls = [];
  /** @type {PromiseWithResolvers<void>} */
  const still = Promise.withResolvers();
  /** @param {string} who @param {Promise<void>} reread */
  const consumer = (who, reread) => ({
    reread: () => reread.then(() => true),
    remote: () => Promise.resolve(calls.push(who)),
    apply: nothing,
  });
  const a = engine("w-a", consumer("A", still.promise), { leaseMs: 300 });
  const b = engine("w-b", consumer("B", nothing()));
  const late = a.process(await taken(a));
  await pause(400);
  assert.equal(await b.process(await taken(b)), "done");
  still.resolve();
  assert.equal(await late, "lost");
  assert.deepEqual(calls, ["B"]);
});

test("a remote call ends with its lease, before another worker may take the job", async () => {
  await waiting("once:hangs");
  /** @type {AbortSignal | undefined} */
  let given;
  const hangs = {
    /** @param {unknown} _ @param {AbortSignal} [signal] */
    remote: (_, signal) => {
      given = signal;
      return Promise.withResolvers().promise;
    },
    apply: nothing,
  };
  const a = engine("w-hangs", hangs, { leaseMs: 500 });
  const job = await taken(a);
  const begun = performance.now();
  assert.equal(await a.process(job), "retry");
  const took = Math.round(performance.now() - begun);
  assert.ok(took < 2000, `the call was given up after ${String(took)} ms`);
  assert.equal(given?.aborted, true);
  await db.sql("delete from app.outbox_events");
});

/** A supplier that knows what it did, in the hands of a worker that is killed right after the call. */
function supplier() {
  /** @type {string[]} */
  const sent = [];
  /** @type {string[]} */
  const recorded = [];
  const state = { open: true, broken: false };
  /** @type {import("../dist/src/outbox.js").Handler} */
  const consumer = {
    reread: () => Promise.resolve(state.open),
    reconcile: (job) => Promise.resolve(sent.includes(job.op_key) ? { known: true } : null),
    remote: (job) => Promise.resolve(sent.push(job.op_key)),
    apply: (_, job) => {
      if (state.broken) return Promise.reject(new Error("a constraint"));
      recorded.push(job.op_key);
      return Promise.resolve();
    },
  };
  return { sent, recorded, state, consumer };
}
/** What the others see of a worker that was killed: its lease ends. */
const killed = () =>
  db.sql(
    "update app.outbox_events set lease_until = now() - interval '1 second' where state = 'leased'",
  );

test("an effect that happened is recorded although its subject has closed since", async () => {
  const { sent, recorded, state, consumer } = supplier();
  await waiting("once:closed");
  const first = await taken(engine("w-first", consumer));
  await consumer.remote?.(first);
  await killed();
  state.open = false;
  const next = engine("w-next", consumer);
  assert.equal(await next.process(await taken(next)), "done");
  assert.deepEqual([sent, recorded], [["once:closed"], ["once:closed"]]);
});

test("an effect that did not happen is still skipped once its subject has closed", async () => {
  const { sent, recorded, state, consumer } = supplier();
  await waiting("once:never");
  await taken(engine("w-first", consumer));
  await killed();
  state.open = false;
  const next = engine("w-next", consumer);
  assert.equal(await next.process(await taken(next)), "skipped_stale");
  assert.deepEqual([sent, recorded], [[], []]);
});

test("a dead job that a person replays asks the supplier first: its call is not made twice", async () => {
  const { sent, recorded, state, consumer } = supplier();
  state.broken = true;
  await waiting("once:replay");
  const by = engine("w-replay", consumer, { maxAttempts: 2 });
  assert.equal(await by.process(await taken(by)), "retry");
  await pause(20);
  const last = await taken(by);
  assert.equal(await by.process(last), "dead");
  state.broken = false;
  assert.equal(await by.replay(last.id, "ops:test", "the constraint is mended"), true);
  await pause(20);
  assert.equal(await by.process(await taken(by)), "done");
  assert.deepEqual([sent, recorded], [["once:replay"], ["once:replay"]]);
});
