// VD-121.10 and VD-121.11: PIN work stands in its own short line and never in the way of a page.
import assert from "node:assert/strict";
import { availableParallelism, loadavg } from "node:os";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { Identity } from "../dist/src/identity/api.js";
import { PEPPER, stage } from "../dist/test/harness.js";

await ensureTemplate();
const { phone, owner, urls, close } = await stage(await cloneDb("pinload"), 1);
after(close);
const [url = ""] = urls;
const PIN = "480913";
const keys = new Identity(PEPPER);
/** A phone that is already bound to its account. @param {string} pin */
async function bound(pin) {
  const mine = phone();
  const { key, hashes, sealed } = keys.number(mine.phone);
  await owner(
    `with made as (insert into app.accounts (phone_key, phone_hash, phone_sealed, pin_hash, age_declared_at, terms_version)
         values ($1, $2, $3, $4, now(), '2026-12') returning id),
       epoch as (insert into app.session_epochs (actor_id, epoch) select id, 1 from made)
     insert into app.bound_phones (device_hash, account_id)
       select sha256(convert_to($5, 'UTF8')), id from made`,
    [key, hashes[0], sealed, pin, mine.device],
  );
  return mine;
}
/** @param {number[]} list */
const p95 = (list) => list.toSorted((a, b) => a - b)[Math.floor(list.length * 0.95)] ?? 0;
/** Times of page reads, one after another, until `work` is done. @param {Promise<unknown>} work */
async function reads(work) {
  const done = new AbortController();
  void work.finally(() => {
    done.abort();
  });
  const times = [];
  while (!done.signal.aborted) {
    const started = performance.now();
    await (await fetch(url + "/api/v1/public/none")).arrayBuffer();
    times.push(performance.now() - started);
  }
  return times;
}
const pause = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));
const machine = () => ({ cores: availableParallelism(), load: loadavg()[0]?.toFixed(1) });
/** A time says something about this code only while the machine has a core to spare. */
const calm = () => (loadavg()[0] ?? 0) < availableParallelism();

test("fifty sign-ins at once: the ones that cannot be checked in a second are told to come back", async () => {
  const pin = await keys.newPin(PIN);
  const people = [];
  for (let i = 0; i < 50; i++) people.push(await bound(pin));
  const quiet = p95(await reads(pause(1500)));
  const entering = Promise.all(people.map((one) => one.enter(PIN)));
  const busy = p95(await reads(entering));
  const replies = await entering;
  const later = replies.filter((reply) => reply.status === 429);
  const entered = replies.filter((reply) => reply.status === 200).length;
  const line = { entered, later: later.length, quiet: quiet.toFixed(1), busy: busy.toFixed(1) };
  console.log(JSON.stringify({ evidence: "50 sign-ins, page p95 ms", ...line, ...machine() }));
  assert.equal(entered + later.length, 50);
  assert.ok(entered >= 2);
  assert.ok(later.every((reply) => Number(reply.wait) >= 1 && Number(reply.wait) <= 5));
  if (calm()) assert.ok(busy < quiet + 25, "a page never waits for a PIN");
});

test("ten sign-ins a second beside page reads: 95 of 100 answer in under a second", async () => {
  const pin = await keys.newPin(PIN);
  const people = [];
  for (let i = 0; i < 80; i++) people.push(await bound(pin));
  const entering = Promise.all(
    people.map(async (one, i) => {
      await pause(i * 100);
      const started = performance.now();
      const { status } = await one.enter(PIN);
      return { status, ms: performance.now() - started };
    }),
  );
  const pages = p95(await reads(entering));
  const seen = await entering;
  const slow = p95(seen.map((one) => one.ms));
  const started = performance.now();
  for (let i = 0; i < 10; i++) await keys.pinMatches(PIN, pin);
  const perSecond = 10_000 / (performance.now() - started);
  const line = { p95: slow.toFixed(0), pages: pages.toFixed(1), perSecond: perSecond.toFixed(1) };
  // Two at a time, and a machine kept at 70% of what it can do.
  const processes = Math.ceil(500 / (perSecond * 2 * 0.7));
  console.log(
    JSON.stringify({
      evidence: "10 sign-ins/s",
      ...line,
      processesFor500: processes,
      ...machine(),
    }),
  );
  assert.ok(seen.every((one) => one.status === 200 || one.status === 429));
  if (!calm()) return;
  assert.ok(seen.every((one) => one.status === 200));
  assert.ok(slow < 1000);
});
