// VD-501.08: one ticket cannot flood, its neighbours behind the same address never feel it, and what was refused costs nothing.
import assert from "node:assert/strict";
import { test } from "node:test";
import { beacon, events, send, ticket } from "../../../db/test/beacon-lab.ts";
import { adminOf, uuid, wait } from "../../../db/test/drama-lab.ts";

const twenty = () => Array.from({ length: 20 }, () => beacon());
/** The budgets turn with the clock's minute: begin early enough in one. */
async function earlyInAMinute() {
  const left = 60_000 - (Date.now() % 60_000);
  if (left < 25_000) await wait(left + 50);
}

test("one ticket sends 10,000 records beside 2,000 tickets on its address: 120 are stored, 429 for the rest, and no other phone is refused", async () => {
  await earlyInAMinute();
  const viewer = uuid();
  const flood = ticket(viewer);
  /** @typedef {{ status: number, wait: string | null }} Said */
  /** @type {Said[]} */
  const floods = [];
  /** @type {Said[]} */
  const others = [];
  /** @type {(to: Said[], text: string, records: unknown[]) => Promise<void>} */
  const say = async (to, text, records) => {
    const { status, headers } = await send(text, records);
    to.push({ status, wait: headers.get("retry-after") });
  };
  const calls = Array.from({ length: 500 }, () => [
    () => say(floods, flood, twenty()),
    ...Array.from({ length: 4 }, () => () => say(others, ticket(), [beacon()])),
  ]).flat();
  const rest = calls.values();
  const phones = Array.from({ length: 40 }, async () => {
    for (const call of rest) await call();
  });
  await Promise.all(phones);
  /** @type {(answers: Said[], status: number) => number} */
  const count = (answers, status) => answers.filter((r) => r.status === status).length;
  assert.deepEqual([count(others, 200), others.length], [2000, 2000]);
  assert.deepEqual([count(floods, 200), count(floods, 429)], [6, 494]);
  assert.equal((await events(viewer)).length, 120, "a refused call never reaches the database");
  const refused = floods.filter((r) => r.status === 429);
  assert.ok(refused.every((r) => Number(r.wait) >= 1 && Number(r.wait) <= 60));
});

test("the day's limit stands in the ticket", async () => {
  const small = ticket(uuid(), { beacons: 3 });
  assert.equal((await send(small, [beacon(), beacon()])).status, 200);
  const r = await send(small, [beacon(), beacon()]);
  assert.equal(r.status, 429);
  assert.ok(Number(r.headers.get("retry-after")) <= 86_400);
});

test("records that were refused because the database is away cost nothing of the minute and nothing of the day", async (t) => {
  await earlyInAMinute();
  const lock = await adminOf();
  t.after(() => lock.end());
  await lock.query("begin");
  await lock.query("lock table app.watch_events in access exclusive mode");
  const viewer = uuid();
  const text = ticket(viewer, { beacons: 120 });
  const answers = await Promise.all(Array.from({ length: 6 }, () => send(text, twenty())));
  assert.deepEqual(
    answers.map((r) => r.status),
    [503, 503, 503, 503, 503, 503],
  );
  await lock.query("rollback");
  assert.equal((await send(text, twenty())).status, 200, "the phone brings what it kept");
  assert.equal((await events(viewer)).length, 20);
});
