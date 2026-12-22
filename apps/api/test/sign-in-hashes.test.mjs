// VD-121.10: however many phones sign in at once, a process hashes two PINs at a time and tells the late ones when to come back.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { cloneDb, ensureTemplate } from "../../../db/testdb.mjs";
import { stage } from "../dist/test/harness.js";

/** Loaded into the API before its own code: it says how many hashes are running, each time that is more than ever before. */
const COUNTER = `import crypto from "node:crypto";
  const { argon2 } = crypto;
  let [running, most] = [0, 0];
  crypto.argon2 = (kind, cost, done) => {
    running += 1;
    if (running > most) console.log(JSON.stringify({ msg: "hashes_at_once", most: (most = running) }));
    argon2(kind, cost, (...answer) => { running -= 1; done(...answer); });
  };`;
await ensureTemplate();
const { apis, phone, close } = await stage(await cloneDb("hashes"), 1, {
  NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(COUNTER)}`,
});
after(close);
const PIN = "480913";
const PEOPLE = 50;

test("fifty sign-ins at once on one process: never more than two hashes at a time, and the rest come back in 1 to 5 seconds", async () => {
  const people = Array.from({ length: PEOPLE }, () => phone());
  for (const one of people) assert.equal((await one.join(PIN)).status, 201);
  const replies = await Promise.all(people.map((one) => one.enter(PIN)));
  const later = replies.filter((reply) => reply.status === 429);
  const entered = replies.filter((reply) => reply.status === 200).length;
  const most = apis.flatMap((api) => api.logs).filter((line) => line.includes("hashes_at_once"));
  console.log(JSON.stringify({ evidence: "50 sign-ins, 1 process", entered, later: later.length }));
  assert.match(String(most.at(-1)), /"most":2\}$/u);
  assert.equal(entered + later.length, PEOPLE);
  assert.ok(entered > 0);
  assert.ok(later.every((reply) => Number(reply.wait) >= 1 && Number(reply.wait) <= 5));
});
