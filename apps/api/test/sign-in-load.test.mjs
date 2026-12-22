// VD-121.10 and VD-121.11: PIN work stands in its own short line and never in the way of a page.
import assert from "node:assert/strict";
import { availableParallelism, loadavg } from "node:os";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { Identity } from "../dist/src/identity/api.js";
import { calm, PEPPER, stage } from "../dist/test/harness.js";

await ensureTemplate();
// PIN work has machines of its own (ruling 56): phones sign in at the first process, pages are read from the second.
const db = await cloneDb("pinload");
const { phone, owner, urls, close } = await stage(db, 2, {
  RATE_LIMIT_PER_MIN: "100000",
  RATE_LIMIT_IP_PER_MIN: "100000",
});
after(close);
const [, pages = ""] = urls;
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
const { body } = await (await bound(await keys.newPin(PIN))).enter(PIN);
const reader = { headers: { authorization: `Bearer ${body.sessionToken}` } };
/** @param {number[]} list */
const p95 = (list) => list.toSorted((a, b) => a - b)[Math.floor(list.length * 0.95)] ?? 0;
/** Times of reading a page that asks the database, one after another, until `work` is done. @param {Promise<unknown>} work */
async function reads(work) {
  const done = new AbortController();
  void work.finally(() => {
    done.abort();
  });
  const times = [];
  while (!done.signal.aborted) {
    const started = performance.now();
    const page = await fetch(pages + "/api/v1/me/sessions", reader);
    assert.equal(page.status, 200, await page.text());
    times.push(performance.now() - started);
  }
  return times;
}
const pause = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));
const machine = () => ({ cores: availableParallelism(), load: loadavg()[0]?.toFixed(1) });
/** One machine of .do/app.yaml, apps-s-1vcpu-1gb: its processors, and dollars a month on the host's price page (December 2026). */
const MACHINE = { vcpus: 1, usd: 12 };
/** Machines for 500 sign-ins a second, each kept at 70% of its processors. @param {string} stored */
async function machinesFor500(stored) {
  const before = process.cpuUsage();
  for (let i = 0; i < 20; i++) await keys.pinMatches(PIN, stored);
  const { user, system } = process.cpuUsage(before);
  const cpuMs = (user + system) / 20_000;
  const machines = Math.ceil((500 * cpuMs) / 1000 / (MACHINE.vcpus * 0.7));
  return { cpuMsPerPin: cpuMs.toFixed(1), machinesFor500: machines, usd: machines * MACHINE.usd };
}

test("fifty sign-ins at once: the ones that cannot be checked in a second are told to come back", async (t) => {
  const pin = await keys.newPin(PIN);
  const people = [];
  for (let i = 0; i < 50; i++) people.push(await bound(pin));
  const still = [],
    beside = [],
    replies = [];
  for (let round = 0; round < 3; round++) {
    still.push(...(await reads(pause(500))));
    const entering = Promise.all(people.map((one) => one.enter(PIN)));
    beside.push(...(await reads(entering)));
    replies.push(...(await entering));
  }
  const quiet = p95(still),
    busy = p95(beside);
  const later = replies.filter((reply) => reply.status === 429);
  const entered = replies.filter((reply) => reply.status === 200).length;
  const line = { entered, later: later.length, quiet: quiet.toFixed(1), busy: busy.toFixed(1) };
  console.log(JSON.stringify({ evidence: "50 sign-ins, page p95 ms", ...line, ...machine() }));
  assert.equal(entered + later.length, 150);
  assert.ok(entered >= 6);
  assert.ok(later.every((reply) => Number(reply.wait) >= 1 && Number(reply.wait) <= 5));
  // A hash takes 20 ms and more. The plan's 10 percent needs two machines: here both processes share one.
  if (calm(t)) assert.ok(busy - quiet < 5, "a page never waits for a PIN");
});

test("ten sign-ins a second beside page reads: 95 of 100 answer in under a second", async (t) => {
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
  const line = { p95: slow.toFixed(0), pages: pages.toFixed(1), ...(await machinesFor500(pin)) };
  console.log(JSON.stringify({ evidence: "10 sign-ins/s", ...line, ...machine() }));
  assert.ok(seen.every((one) => one.status === 200 || one.status === 429));
  if (!calm(t)) return;
  assert.ok(seen.every((one) => one.status === 200));
  assert.ok(slow < 1000);
});
