// VD-424.02 (plan 07): a ranking that fails is left alone, tried once a second, and taken back at its first good answer.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { before, test } from "node:test";

const FILE = join(import.meta.dirname, "../dist/src/drama/feed/breaker.js");
/** @type {typeof import("../dist/src/drama/feed/breaker.js")} */
let file;
before(async () => {
  assert.equal(existsSync(FILE), true, "the breaker exists");
  file = await import("../dist/src/drama/feed/breaker.js");
});
/** A breaker whose clock the test moves. */
function planted() {
  const clock = { ms: 1_000_000 };
  /** @type {string[]} */
  const said = [];
  const breaker = new file.Breaker({
    budget: 40,
    now: () => clock.ms,
    say: (msg) => {
      said.push(`${clock.ms} ${msg}`);
    },
  });
  return { clock, said, breaker };
}
/** @returns {unknown} */
const none = () => null;
const bad = () => Promise.reject(new Error("dead"));

test("VD-424.02 after 20 failures in a row it is off, one try a second, and back at the first good answer", async () => {
  const { clock, said, breaker } = planted();
  let tries = 0;
  const dead = () => {
    tries += 1;
    return bad();
  };
  for (let i = 0; i < 100; i += 1) assert.equal(await breaker.run(dead, none), null);
  assert.equal(tries, 20);
  assert.deepEqual(said, ["1000000 feed_ranking_off"]);
  for (let i = 0; i < 100; i += 1) {
    clock.ms += 100;
    await breaker.run(dead, none);
  }
  assert.equal(tries, 30, "10 seconds, 10 tries");
  clock.ms += 1000;
  assert.equal(await breaker.run(() => Promise.resolve("order"), none), "order");
  assert.equal(await breaker.run(() => Promise.resolve("order"), none), "order");
  assert.deepEqual(said, ["1000000 feed_ranking_off", "1011000 feed_ranking_on"]);
});

test("VD-424.02 19 failures and a good answer start the count again", async () => {
  const { said, breaker } = planted();
  for (let turn = 0; turn < 3; turn += 1) {
    for (let i = 0; i < 19; i += 1) await breaker.run(bad, none);
    assert.equal(await breaker.run(() => Promise.resolve(1), none), 1);
  }
  assert.deepEqual(said, []);
});

test("VD-424.02 nobody waits longer than the budget, and a late fault crashes nothing", async () => {
  const { breaker } = planted();
  const start = performance.now();
  const late = () =>
    new Promise((_, fail) => {
      setTimeout(() => {
        fail(new Error("late"));
      }, 120);
    });
  assert.equal(await breaker.run(late, none), null);
  assert.ok(performance.now() - start < 110, "it waited for the ranking");
  await new Promise((done) => setTimeout(done, 150));
});
