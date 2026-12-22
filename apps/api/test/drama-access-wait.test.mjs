// VD-117.08, VD-809.13 (plan 07): a player that waits on a locked episode hears of its grant in the call that is already open.
import assert from "node:assert/strict";
import { loadavg } from "node:os";
import { after, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { only } from "../../../db/test/drama.ts";
import { creator, openApi, released as release } from "../../../db/test/drama-api.ts";
import { startApi } from "../dist/test/harness.js";

/** @typedef {import("../../../db/test/drama.ts").Account} Account */
const { s, call, close } = await openApi("access_wait", startApi);
after(close);

const { account: owner } = await creator(s, call);
const { id } = await release(s, call, [owner, 8]);
/** The answer to a call that waits, and how long it took. @param {Account | undefined} as @param {string} wait @param {string} [drama] */
async function waiting(as, wait, drama = id) {
  const began = performance.now();
  const answer = await call(`GET /api/v1/dramas/${drama}/access?wait=${wait}`, { as });
  return { answer, at: performance.now(), ms: performance.now() - began };
}
/** @param {Awaited<ReturnType<typeof waiting>>} waited */
const words = ({ answer }) => answer.body.ranges.map((r) => `${r.from}-${r.to} ${r.access}`);
/** @param {Account} who */
const grant = async (who) =>
  only(
    await s.asWorker(
      `insert into app.grants (account_id, drama_id, source, source_key)
       values ($1, $2, 'promo', gen_random_uuid()::text) returning id`,
      [who.id, id],
    ),
  ).id;
const count = (/** @type {number} */ n) => Array.from({ length: n }, (_, i) => i);

test("VD-117.08 of 100 players that wait on episode 6 each hears of its grant in the open call, 95 within 2 seconds of the write", async () => {
  const times = await Promise.all(
    count(100).map(async (i) => {
      const who = await s.account();
      const answer = waiting(who, "6");
      await sleep(500 + 100 * i);
      await grant(who);
      const written = performance.now();
      const heard = await answer;
      assert.deepEqual(words(heard), ["1-5 free", "6-8 granted"]);
      return heard.at - written;
    }),
  );
  times.sort((a, b) => a - b);
  const [middle = 0, slow = 0, last = 0] = [times[49], times[94], times[99]].map((ms) =>
    Math.round(ms ?? 0),
  );
  console.log(`grant to answer: ${middle} ms, 95 of 100 within ${slow} ms, longest ${last} ms`);
  assert.ok(last < 5_000, `the slowest took ${last} ms`);
  if ((loadavg()[0] ?? 0) < 4) assert.ok(slow <= 2_000, `95 of 100 took ${slow} ms`);
  else console.log("not timed: the machine is busy");
});

test("VD-117.08 nobody waits for what is open already, for a number that is not out, or with a wrong question", async () => {
  const [holder, other] = [await s.account(), await s.account()];
  await grant(holder);
  const locked = ["1-5 free", "6-8 locked"];
  for (const [who, wait, ranges] of /** @type {const} */ ([
    [other, "5", locked],
    [holder, "6", ["1-5 free", "6-8 granted"]],
    [owner, "6", ["1-5 free", "6-8 granted"]],
    [other, "9", locked],
    [other, "500", locked],
  ])) {
    const heard = await waiting(who, wait);
    assert.deepEqual(words(heard), ranges, wait);
    assert.ok(heard.ms < 1_000, `wait=${wait} took ${heard.ms} ms`);
  }
  for (const wrong of ["0", "-6", "six", "6.5", "501", "", "6&wait=7"]) {
    const { answer } = await waiting(other, wrong);
    assert.deepEqual([answer.status, answer.body.code], [400, "VALIDATION_FAILED"], wrong);
    assert.deepEqual(answer.body.issues, [{ path: "wait", code: "invalid" }], wrong);
  }
  assert.equal((await waiting(undefined, "6")).answer.status, 401);
  const ended = await s.account();
  await s.seed("update app.sessions set revoked_at = now() where account_id = $1", [ended.id]);
  assert.equal((await waiting(ended, "6")).answer.body.code, "SESSION_EXPIRED");
  const unknown = "00000000-0000-4000-8000-000000000000";
  assert.equal((await waiting(other, "6", unknown)).answer.status, 404);
});

test("VD-117.08 the call ends by itself after 20 seconds and with the drama, and a caller without a grant reads locked", async () => {
  const patient = await s.account();
  const { id: held } = await release(s, call, [owner, 6]);
  const alone = waiting(patient, "6");
  const during = waiting(patient, "6", held);
  await sleep(1_500);
  await s.seed("update app.dramas set held = true where id = $1", [held]);
  assert.equal((await during).answer.status, 404, "a drama that is held while somebody waits");
  const heard = await alone;
  assert.deepEqual(words(heard), ["1-5 free", "6-8 locked"]);
  assert.ok(heard.ms > 18_000 && heard.ms < 25_000, `without a grant after ${heard.ms} ms`);
});

const DONE =
  "select sum(xact_commit)::int as n from pg_stat_database where datname = current_database()";
test("VD-117.08 60 callers who have left cost nothing more, and a stopping server ends the call at once", async (t) => {
  const who = await s.account();
  const second = await startApi({ DATABASE_URL: s.url });
  t.after(second.stop);
  const url = `${second.url}/api/v1/dramas/${id}/access?wait=6`;
  const headers = { authorization: `Bearer ${who.token}` };
  const leaving = new AbortController();
  const left = Promise.allSettled(
    count(60).map(() => fetch(url, { headers, signal: leaving.signal })),
  );
  await sleep(1_500);
  leaving.abort();
  await left;
  await sleep(1_200);
  const work = async () => only(await s.seed(DONE)).n;
  const before = await work();
  await sleep(3_000);
  const later = (await work()) - before;
  assert.ok(later < 60, `${later} transactions in 3 s for 60 callers who have left`);
  const last = fetch(url, { headers });
  await sleep(500);
  const began = performance.now();
  const [answer] = await Promise.all([last, second.stop()]);
  assert.equal(answer.status, 200);
  assert.ok(performance.now() - began < 4_000, "a stopping server does not wait for a held call");
});
