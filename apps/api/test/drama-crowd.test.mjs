// VD-311.07, VD-507.08 and what one address may add to the public numbers in a day: a real crowd never feels it, a script behind one
// address does.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { pathToFileURL } from "node:url";
import { beacon, ep, events, send, state, ticket } from "../../../db/test/beacon-lab.ts";
import { edgeEnv, get, openDouble, putFiles } from "../../../db/test/edge-lab.ts";
import { countNow, days, now } from "../../../db/test/roll-lab.ts";
import {
  ask,
  boot,
  built,
  inLines,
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
  const at = Date.now();
  const views = people.flatMap((viewer) => episodes.map((episode) => ({ viewer, episode })));
  let counted = 0;
  for (const view of views)
    for (const ms of [at - 60_000, at - 30_000, at])
      counted += Number(crowd.counts("203.0.113.7", { ...view, ms }));
  assert.equal(counted, 5000 * 40 * 3);
  const [late, first] = [uuid(), people[0]];
  const [episode] = episodes;
  const counts = (/** @type {string} */ address, /** @type {object} */ view) =>
    crowd.counts(address, { episode, ms: at, ...view });
  assert.equal(counts("203.0.113.7", { viewer: late }), false);
  assert.equal(
    counts("203.0.113.7", { viewer: late }),
    false,
    "and it stays so when it is sent again",
  );
  assert.equal(
    counts("::ffff:203.0.113.7", { viewer: uuid() }),
    false,
    "the same address, written longer",
  );
  assert.equal(counts("203.0.113.8", { viewer: late }), true);
  assert.equal(
    counts("203.0.113.7", { viewer: people.at(-1) }),
    true,
    "a play that is counted goes on",
  );
  assert.equal(
    counts("203.0.113.7", { viewer: first, ms: at - DAY }),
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

test("VD-311.07 5,000 new guests in an hour from one address: all get tickets and play, nobody is refused; 500 people with tickets there play and count as before", async () => {
  const env = await edgeEnv("bunny");
  await openDouble(env);
  await putFiles(now.drama);
  const door = await boot(env);
  const mint = async (more = {}) => {
    const r = await ask(door, "POST /api/v1/viewer/ticket", more);
    assert.equal(r.status, 200);
    return String((await read(r)).ticket);
  };
  const page = `GET /api/v1/public/dramas/${String(now.drama.id)}/next`;
  const play = async (/** @type {string} */ text) => {
    const [first] = (await read(await ask(door, page))).episodes;
    assert.equal((await get(first.play, first.play.file)).status, 200);
    const told = await send(text, [beacon({ episode: first.id })], { at: door });
    assert.deepEqual([told.status, (await read(told)).accepted], [200, 1]);
  };
  const known = await Promise.all(uuids(500).map(() => mint()));
  await Promise.all([
    inLines(uuids(5000), async () => play(await mint()), 40),
    inLines(known, async (old) => play(await mint({ ticket: old })), 4),
  ]);
  await countNow();
  const numbers = (await days()).map((/** @type {any} */ day) => [day.views, day.removed]);
  assert.deepEqual(numbers, [[5500, 0]]);
});

test("VD-311.07 past the day's limit of an address its phones are served as before and stay in the raw records; only the public numbers stop, and somebody is told before", async () => {
  const fill = `import { existsSync } from "node:fs";
    import { createRequire } from "node:module";
    const use = createRequire(${JSON.stringify(pathToFileURL(CROWD).href)});
    const { crowd } = existsSync(${JSON.stringify(CROWD)}) ? use(${JSON.stringify(CROWD)}) : { crowd: null };
    for (let i = 0; crowd && i < 199997; i++) crowd.counts("127.0.0.1", { viewer: String(i).padStart(12, "0"), episode: "of-the-crowd", ms: Date.now() });`;
  const full = await boot({
    NODE_OPTIONS: `--import=data:text/javascript,${encodeURIComponent(fill)}`,
  });
  const told = () => full.logs.filter((line) => line.includes("watch_crowd"));
  assert.deepEqual(
    told().map((line) => JSON.parse(line).views),
    [150_000],
    "said while every view still counts",
  );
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
  for (const v of people) assert.equal((await say(v)).status, 200);
  assert.deepEqual(await stored(), [2, 2, 2, 2, 2]);
  for (const v of people) assert.equal((await state(v)).length, 1, "everybody keeps the place");
  const { id } = await newAccount();
  assert.equal((await send(ticket(id, { member: true }), [beacon()], { at: full })).status, 200);
  assert.equal((await events(id)).length, 1);
  await countNow();
  const numbers = (await days()).map((/** @type {any} */ day) => [day.starts, day.views]);
  const [guests, member] = [3, 1]; // an account needs a phone number, so it always counts
  assert.deepEqual(numbers, [[guests * 2 + member, guests + member]]);
  assert.equal(told().length, 1, "said once");
  for (const name of ["127.0.0.1", ...people]) assert.ok(!told().join("").includes(name));
});
