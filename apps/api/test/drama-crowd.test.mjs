// VD-507.08 and what one address may add to the public numbers in a day: a real crowd never feels it, a script behind one address does.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { beacon, ep, events, send, state, ticket } from "../../../db/test/beacon-lab.ts";
import { countNow } from "../../../db/test/roll-lab.ts";
import {
  boot,
  built,
  newAccount,
  read,
  rowOf,
  rowsOf,
  uuid,
  uuids,
} from "../../../db/test/drama-lab.ts";

const CROWD = new URL("../dist/src/drama/watch/crowd.js", import.meta.url).pathname;
const DAY = 86_400_000;

test("5,000 phones behind one address, 40 episodes each: every record counts, the next person's do not, and other addresses go on", async () => {
  assert.ok(existsSync(CROWD), "nothing limits what one address adds to the public numbers");
  const { Crowd } = await built("apps/api/dist/src/drama/watch/crowd.js");
  const crowd = new Crowd();
  /** @type {string[][]} */
  const [people = [], episodes = []] = [uuids(5000), uuids(40)];
  const now = Date.now();
  const views = people.flatMap((viewer) => episodes.map((episode) => ({ viewer, episode })));
  let counted = 0;
  for (const view of views)
    for (const ms of [now - 60_000, now - 30_000, now])
      counted += Number(crowd.counts("203.0.113.7", { ...view, ms }));
  assert.equal(counted, 5000 * 40 * 3);
  const [late, first] = [uuid(), people[0]];
  const [episode] = episodes;
  const ask = (/** @type {string} */ address, /** @type {object} */ view) =>
    crowd.counts(address, { episode, ms: now, ...view });
  assert.equal(ask("203.0.113.7", { viewer: late }), false);
  assert.equal(
    ask("203.0.113.7", { viewer: late }),
    false,
    "and it stays so when it is sent again",
  );
  assert.equal(
    ask("::ffff:203.0.113.7", { viewer: uuid() }),
    false,
    "the same address, written longer",
  );
  assert.equal(ask("203.0.113.8", { viewer: late }), true);
  assert.equal(
    ask("203.0.113.7", { viewer: people.at(-1) }),
    true,
    "a play that is counted goes on",
  );
  assert.equal(
    ask("203.0.113.7", { viewer: first, ms: now - DAY }),
    false,
    "each day is a view of its own",
  );
});

/** What one phone does in ten minutes: a few episodes, some swiped away at once, some in two halves, and a pause before the next. */
function evening(/** @type {number} */ phone) {
  let at = Date.now() - 600_000 + (phone % 97) * 1000;
  const stays = Array.from(
    { length: 1 + (phone % 4) },
    (_, k) => [700 + (phone % 2000), 12_000, 31_000 + (phone % 9) * 1000][(phone + k) % 3] ?? 0,
  );
  const records = stays.flatMap((stay, k) => {
    const half = Math.floor(stay / 2);
    const one = { episode: ep(1 + k), play: phone * 10 + k, at };
    at += stay + (phone % 13) * 700;
    if (phone % 5 > 0) return [{ ...one, watched: stay, played: stay, to: stay }];
    const part = { ...one, watched: half, played: half, to: half };
    return [part, { ...part, start: null, at: one.at + 1, to: stay }];
  });
  return { stays, records: records.map((r) => beacon(r)) };
}

test("a real crowd: 5,000 phones behind one address watch one hit drama with pauses and swipes, none is removed and every view counts", async () => {
  const phones = Array.from({ length: 5000 }, (_, i) => evening(i));
  const stays = phones.flatMap((phone) => phone.stays);
  const rest = phones.values();
  /** @type {Record<number, number>} */
  const answers = {};
  const line = async () => {
    for (const { records } of rest) {
      const { status } = await send(ticket(), records);
      answers[status] = (answers[status] ?? 0) + 1;
    }
  };
  await Promise.all(Array.from({ length: 40 }, line));
  assert.deepEqual(answers, { 200: 5000 });
  await countNow();
  const sums = await rowOf(
    "select sum(starts)::int as starts, sum(views)::int as views, sum(removed)::int as removed from app.episode_days",
  );
  const views = stays.filter((stay) => stay >= 3000).length;
  assert.deepEqual(sums, { starts: stays.length, views, removed: 0 });
});

test("past the day's limit of an address its phones are served as before and keep their places; only the public numbers stop", async () => {
  const fill = `import { existsSync } from "node:fs";
    import { createRequire } from "node:module";
    const use = createRequire(${JSON.stringify(pathToFileURL(CROWD).href)});
    const { crowd } = existsSync(${JSON.stringify(CROWD)}) ? use(${JSON.stringify(CROWD)}) : { crowd: null };
    for (let i = 0; crowd && i < 199997; i++) crowd.counts("127.0.0.1", { viewer: String(i).padStart(12, "0"), episode: "of-the-crowd", ms: Date.now() });`;
  const full = await boot({
    NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(fill)}`,
  });
  /** @type {string[]} */
  const people = uuids(5);
  const say = (/** @type {string} */ v) => send(ticket(v), [beacon()], { at: full });
  const stored = async () => {
    const sql = "select viewer_id from app.watch_events where viewer_id = any($1)";
    const rows = await rowsOf(sql, [people]);
    return people.map((v) => rows.filter((/** @type {any} */ r) => r.viewer_id === v).length);
  };
  for (const v of people) {
    const r = await say(v);
    assert.deepEqual([r.status, (await read(r)).accepted], [200, 1]);
  }
  assert.deepEqual(await stored(), [1, 1, 1, 0, 0]);
  for (const v of people) assert.equal((await say(v)).status, 200);
  assert.deepEqual(await stored(), [2, 2, 2, 0, 0], "a play that is counted goes on being counted");
  for (const v of people) assert.equal((await state(v)).length, 1, "everybody keeps the place");
  const { id } = await newAccount();
  assert.equal((await send(ticket(id, { member: true }), [beacon()], { at: full })).status, 200);
  assert.equal((await events(id)).length, 1, "a member counts: an account needs a phone number");
  const told = full.logs.filter((line) => line.includes("watch_crowd"));
  assert.equal(told.length, 1, "said once");
  for (const name of ["127.0.0.1", ...people]) assert.ok(!told.join("").includes(name));
});
