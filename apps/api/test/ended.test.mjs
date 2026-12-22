// VD-121.13 and VD-123.03: signed reads cost no session query, and the list of ended phones is one small query in three seconds.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { accessKeys, EndedSessions, issueAccess } from "../dist/src/access/api.js";
import { sessions } from "../dist/src/session.js";

const keys = accessKeys("n".repeat(32) + "," + "o".repeat(32), false);
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("the list asks for ten minutes once, then for what is new, and keeps an entry as long as a token lives", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  /** @type {unknown[]} */
  const asked = [];
  let rows = [{ session_id: "one", reason: "ended" }];
  let up = true;
  const query = (/** @type {string} */ _sql, /** @type {number[]} */ values) => {
    asked.push(values[0]);
    return up ? Promise.resolve({ rows }) : Promise.reject(new Error("synthetic"));
  };
  const ended = new EndedSessions({ query }, () => {
    // An outage is said; the next test counts how often.
  });
  await ended.start();
  assert.equal(ended.reason("one"), "ended");
  assert.equal(ended.reason("two"), undefined);
  rows = [{ session_id: "two", reason: "pin_changed" }];
  t.mock.timers.tick(3000);
  await settle();
  assert.equal(ended.reason("two"), "pin_changed");
  up = false;
  for (let i = 0; i < 10; i++) {
    t.mock.timers.tick(3000);
    await settle();
  }
  assert.equal(ended.reason("one"), "ended", "a database that is away takes nothing off the list");
  up = true;
  rows = [];
  t.mock.timers.tick(3000);
  await settle();
  assert.deepEqual([asked[0], asked[1], asked.at(-1)], [660, 13, 43], "an outage is caught up");
  for (let i = 0; i < 220; i++) {
    t.mock.timers.tick(3000);
    await settle();
  }
  assert.equal(ended.reason("one"), undefined);
  assert.equal(asked.length, 233, "one query in three seconds");
  ended.stop();
  t.mock.timers.tick(9000);
  assert.equal(asked.length, 233);
});

test("ten thousand signed reads and ten thousand changed tokens ask the database nothing", () => {
  let queries = 0;
  const nobody = new EndedSessions({ query: () => Promise.resolve({ rows: [] }) }, () =>
    assert.fail("no outage"),
  );
  const pool = () => {
    queries += 1;
    throw new Error("no database here");
  };
  const identify = sessions(pool, keys, nobody);
  const now = new Date();
  const seen = { signed: 0, refused: 0 };
  for (let i = 0; i < 20_000; i++) {
    const who = { accountId: randomUUID(), sessionId: randomUUID(), generation: 1, shared: false };
    const signer = i % 4 < 2 ? keys : keys.slice(1);
    const life = { now, sessionEnds: new Date(now.getTime() + 60_000) };
    const { accessToken } = issueAccess(signer, who, life);
    const authorization =
      "Bearer " + (i % 2 === 0 ? accessToken : accessToken.replace(who.accountId, randomUUID()));
    /** @type {{ session?: { accountId: string }, sessionRefused?: object }} */
    const locals = {};
    const next = () => {
      if (locals.session?.accountId === who.accountId) seen.signed += 1;
      if (locals.sessionRefused !== undefined) seen.refused += 1;
    };
    Reflect.apply(identify, null, [{ headers: { authorization } }, { locals }, next]);
  }
  assert.deepEqual({ ...seen, queries }, { signed: 10_000, refused: 10_000, queries: 0 });
});

test("a list that cannot be read for more than five seconds is said once, and again for the next time", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"], now: 0 });
  let [up, told] = [true, 0];
  const list = new EndedSessions(
    { query: () => (up ? Promise.resolve({ rows: [] }) : Promise.reject(new Error("synthetic"))) },
    () => {
      told += 1;
    },
  );
  const turn = async (/** @type {boolean} */ good) => {
    up = good;
    t.mock.timers.tick(3000);
    await settle();
    return told;
  };
  await list.start();
  assert.equal(await turn(false), 0, "three seconds old");
  assert.equal(await turn(false), 1, "six seconds old");
  assert.equal(await turn(false), 1);
  await turn(true);
  await turn(false);
  assert.equal(await turn(false), 2);
  list.stop();
});
