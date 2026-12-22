// VD-501.07 and VD-502.05: what the count job sets aside, how much it counts instead, and the list that says so.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { beacon, call, send, ticket } from "../../../db/test/beacon-lab.ts";
import {
  countNow,
  creator,
  days,
  ep,
  event,
  now,
  plays,
  rollAll,
  rollOnce,
} from "../../../db/test/roll-lab.ts";
import {
  admin,
  asWorker,
  DAY,
  HOUR,
  indiaDay,
  makeDay,
  newDrama,
  read,
  rowOf,
  rowsOf,
  user,
  uuid,
} from "../../../db/test/drama-lab.ts";

const MINUTE = 60_000;
/** Ms since an hour of India's clock began; it turns at half past the hour of UTC. */
const { ms: into } = await rowOf(
  "select (extract(epoch from now() + interval '30 minutes') % 3600 * 1000)::float8 as ms",
);
/** How many ms ago this minute of the last whole hour of India's clock was. */
const lastHour = (/** @type {number} */ minute) => Number(into) + HOUR - minute * MINUTE;

beforeEach(async () => {
  const { here } = await rowOf("select to_regclass('app.watch_aside') is not null as here");
  assert.equal(here, true, "nothing lists what the count job sets aside");
  await admin.query("truncate app.watch_aside");
});
/** The list: reason, records and minutes. */
const aside = async () =>
  (
    await rowsOf(
      "select reason, sum(records)::int as records, sum(watched_ms)::float8 / 60000 as minutes from app.watch_aside group by reason order by reason",
    )
  ).map((/** @type {any} */ r) => [r.reason, r.records, r.minutes]);
/** Starts, minutes of real time and minutes of picture, over every episode and day. */
const sum = async () => {
  const [row] = await rowsOf(
    "select sum(starts)::int as starts, sum(watched_ms)::float8 / 60000 as real, sum(played_ms)::float8 / 60000 as picture from app.episode_days",
  );
  return [row.starts, row.real, row.picture];
};
/** Ten episodes of this length. */
async function show(/** @type {number} */ durationMs) {
  now.drama = await newDrama(creator.id, { released: 10, durationMs });
}

test("VD-501.07 one viewer claims 90 minutes in one hour and 10 records name unknown ids: 60 minutes counted, 30 minutes and 10 records set aside", async () => {
  await show(15 * MINUTE);
  const viewer = uuid();
  for (let i = 0; i < 9; i++) {
    const at = lastHour(3 + i * 6);
    const time = { watched: 10 * MINUTE, to: 10 * MINUTE, watchedAgo: at, ago: at };
    await event({ viewer, episode: ep(i + 1), ...time });
  }
  for (let i = 0; i < 10; i++) await event({ episode: uuid(), watched: 30_000 });
  await rollAll();
  assert.deepEqual(await sum(), [9, 60, 60]);
  assert.deepEqual(await aside(), [
    ["over_hour", 3, 30],
    ["unknown", 10, 5],
  ]);
  const by = Object.fromEntries((await days()).map((/** @type {any} */ d) => [d.episode_id, d]));
  for (let i = 0; i < 9; i++) {
    const { views, engaged, watched_ms: time } = by[ep(i + 1)];
    const want = i < 6 ? [1, 1, 10 * MINUTE] : [0, 0, 0];
    assert.deepEqual([views, engaged, time], want, `episode ${i + 1}: who comes first is counted`);
  }
});

test("VD-501.07 the hour is one sum however its records come: in many steps, cut inside a record, sent again", async () => {
  await show(15 * MINUTE);
  const viewer = uuid();
  const claims = [];
  for (let i = 0; i < 13; i++) {
    const watchedAgo = lastHour(2 + i * 4);
    const time = { watched: 7 * MINUTE, played: 14 * MINUTE, watchedAgo, ago: watchedAgo };
    claims.push({ id: uuid(), viewer, episode: ep(1 + (i % 10)), play: ++plays.last, ...time });
  }
  for (const claim of claims) await event(claim);
  await admin.query("update app.watch_rolls set done_to = now() - interval '3 hours'");
  let more = true;
  while (more) {
    await admin.query("update app.watch_rolls set span_s = 300"); // five minutes a step, so nearly every record has its own
    more = await rollOnce();
  }
  const list = [["over_hour", 5, 31]]; // eight times 7 minutes, 4 minutes of the ninth, nothing of the last four
  assert.deepEqual(
    await sum(),
    [13, 60, 120],
    "the time of the picture shrinks with the real time",
  );
  assert.deepEqual(await aside(), list);
  for (const claim of claims) await event({ ...claim, ago: 5 * MINUTE });
  await rollAll();
  assert.deepEqual([await sum(), await aside()], [[13, 60, 120], list], "a resend is no new claim");
});

test("VD-501.07 two people who watch two whole hours without a pause lose nothing", async () => {
  await show(90_000);
  for (const viewer of [uuid(), uuid()])
    for (let i = 0; i < 240; i++) {
      const at = lastHour(60 - i / 2 - 0.25);
      const play = Math.floor(i / 3);
      const one = { viewer, play, episode: ep(1 + (play % 10)), watched: 30_000 };
      await event({ ...one, watchedAgo: at, ago: at });
    }
  await rollAll(4);
  assert.deepEqual(await sum(), [160, 240, 240]);
  assert.deepEqual(await aside(), []);
});

test("VD-501.07 each hour of India's clock has its own sixty minutes, on both sides of midnight", async () => {
  await show(15 * MINUTE);
  const viewer = uuid();
  const { ms } = await rowOf(
    "select (extract(epoch from now() - date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') * 1000)::float8 as ms",
  );
  for (const [i, minute] of [-50, -40, -30, -20, -10, 5, 15, 25, 35, 45].entries()) {
    const watchedAgo = Number(ms) - minute * MINUTE;
    await event({ viewer, episode: ep(i + 1), watched: 15 * MINUTE, watchedAgo, ago: HOUR });
  }
  await rollAll();
  assert.deepEqual(await sum(), [10, 120, 120]);
  assert.deepEqual(await aside(), [["over_hour", 2, 30]]);
});

test("VD-501.07 only the worker reads the list, and the API's login changes nothing in it", async () => {
  await event({ episode: uuid() });
  await rollAll();
  for (const sql of ["select * from app.watch_aside", "delete from app.watch_aside"])
    await assert.rejects(user.query(sql), { code: "42501" });
  assert.equal((await asWorker("select * from app.watch_aside")).length, 1);
});

/** Starts, views and time of every day that has any. */
const numbers = async () =>
  (await days()).map((/** @type {any} */ d) => [d.day, d.starts, d.views, d.watched_ms]);

test("VD-502.05 a lost answer sent again on day 4, when its raw day is gone: the numbers stand, and it is listed as late", async () => {
  const [day, viewer] = [await indiaDay(4), uuid()];
  await makeDay(day);
  // Day 0: the record came and was counted, and the answer was lost on its way back.
  const mine = await event({ viewer, ago: 4 * DAY });
  await admin.query("update app.watch_rolls set done_to = now() - interval '97 hours'");
  for (let i = 0; i < 8 * 4; i++) await rollOnce(); // two hours of that day for each shard
  const once = await numbers();
  assert.deepEqual([once, await aside()], [[[day, 1, 1, 5000]], []]);
  await admin.query("update app.watch_rolls set done_to = date_trunc('minute', now())");
  await asWorker("select app.watch_drop('watch_events', $1::date)", [day]);
  assert.equal((await rowsOf("select id from app.watch_events")).length, 0, "its raw day is gone");
  const again = beacon({ id: mine.id, episode: ep(1), play: mine.play, at: Date.now() - 4 * DAY });
  assert.equal((await read(await send(ticket(viewer), [again]))).accepted, 1);
  await countNow();
  assert.deepEqual(await numbers(), once);
  assert.deepEqual(await aside(), [["late", 1, 5000 / MINUTE]]);
});

test("VD-502.05 first sent on day 5: one more on its own day; sent again: still one more; both times listed as late", async () => {
  const [day, text] = [await indiaDay(5), ticket()];
  const mine = beacon({ episode: ep(1), at: Date.now() - 5 * DAY });
  for (const times of [1, 2]) {
    assert.equal((await read(await send(text, [mine]))).accepted, 1);
    await countNow();
    assert.deepEqual(await numbers(), [[day, 1, 1, 5000]]);
    assert.deepEqual(await aside(), [["late", times, (times * 5000) / MINUTE]]);
    await admin.query("truncate app.watch_events"); // that raw day goes too
  }
});

test("VD-502.05 first sent on day 8: only the place and the history have it, and it is listed as too late", async () => {
  const at = Date.now() - 8 * DAY;
  const text = ticket();
  const mine = beacon({ episode: ep(3), to: 7000, watched: 6000, at });
  const { accepted, late } = await read(await send(text, [mine]));
  assert.deepEqual([accepted, late], [1, 1]);
  await countNow();
  assert.deepEqual(await numbers(), []);
  assert.deepEqual(await aside(), [["too_late", 1, 0.1]]);
  const path = `GET progress?drama=${String(now.drama.id)}`;
  const { episodes } = await read(await call(path, { ticket: text }));
  assert.deepEqual(
    episodes.map((/** @type {any} */ e) => [e.id, e.position_ms]),
    [[ep(3), 7000]],
  );
  const { items } = await read(await call("GET history", { ticket: text }));
  const [{ id, at: seen }] = items;
  assert.deepEqual([items.length, id], [1, ep(3)]);
  assert.ok(Math.abs(new Date(seen).getTime() - at) < 5000, "it stands where it belongs in time");
});
