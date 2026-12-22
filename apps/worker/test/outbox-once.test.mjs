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
