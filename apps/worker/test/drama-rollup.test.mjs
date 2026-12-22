// VD-502 and VD-507: raw watch records become starts, views and engaged views, each counted once.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  creator,
  now,
  ep,
  plays,
  event,
  days,
  counts,
  rollAll,
  shareCode,
} from "../../../db/test/roll-lab.ts";
import { HOUR, admin, newDrama, uuid, rowOf } from "../../../db/test/drama-lab.ts";

/** One line of numbers in all, with these starts, views and time watched. @param {number[]} want */
const oneDay = async (want) => {
  const got = (await days()).map((/** @type {any} */ d) => [d.starts, d.views, d.watched_ms]);
  assert.deepEqual(got, [want]);
};

test("starts, views and engaged views: the thresholds, once per viewer, and at most 10 starts", async () => {
  const [short, seen, half, fan] = Array.from({ length: 4 }, () => uuid());
  await event({ viewer: short, watched: 2999 });
  await event({ viewer: seen, watched: 3000 });
  const { play } = await event({ viewer: half, watched: 15_000 });
  await event({ viewer: half, watched: 5_000, start: null, play }); // 20 s of a 40 s episode, in two beacons
  for (let i = 0; i < 25; i++) await event({ viewer: fan, watched: 4000, outcome: "finished" });
  await rollAll();
  const [row, ...rest] = await days();
  assert.equal(rest.length, 0);
  assert.deepEqual([row.starts, row.views, row.engaged], [1 + 1 + 1 + 10, 3, 2]);
  assert.equal(row.finishes, 10);
  assert.equal(row.removed, 15, "what is not counted is said");
});

test("a 60 s episode at double speed: 60 s of picture, 30 s of real time, and the same view and finish as at normal speed", async () => {
  now.drama = await newDrama(creator.id, { released: 6, durationMs: 60_000 });
  const whole = { played: 60_000, to: 60_000, outcome: "finished" };
  await event({ ...whole, episode: ep(1), watched: 30_000 });
  await event({ ...whole, episode: ep(2), watched: 60_000 });
  await rollAll();
  const lines = Object.fromEntries((await days()).map((/** @type {any} */ d) => [d.episode_id, d]));
  const [fast, plain] = [lines[ep(1)], lines[ep(2)]];
  assert.deepEqual([fast.played_ms, fast.watched_ms], [60_000, 30_000]);
  assert.deepEqual([plain.played_ms, plain.watched_ms], [60_000, 60_000]);
  for (const d of [fast, plain]) assert.deepEqual([d.views, d.engaged, d.finishes], [1, 1, 1]);
});

test("double speed: seconds of picture decide, the real seconds stand beside them", async () => {
  await event({ watched: 10_000, played: 20_000 });
  await event({ watched: 2000, played: 4000 });
  await event({ watched: 9000, played: 19_999 });
  await rollAll();
  const [row] = await days();
  assert.deepEqual(
    [row.starts, row.views, row.engaged, row.watched_ms, row.played_ms],
    [3, 3, 1, 21_000, 43_999],
  );
});

test("a tap that fails and is tried again is one start; a play over midnight is one start, a resend that slips over it nothing", async () => {
  const viewer = uuid();
  const { play } = await event({ viewer, start: null, watched: 0, outcome: "failed" });
  await event({ viewer, play, start: 900 });
  await rollAll();
  await event({ viewer, play, ago: 30 * 60_000, start: null });
  await rollAll();
  const [one, ...more] = await days();
  assert.equal(more.length, 0);
  assert.deepEqual([one.starts, one.views, one.watched_ms], [1, 1, 10_000]);
  await admin.query(
    "truncate app.watch_events, app.watch_viewers, app.episode_days, app.day_counts",
  );
  const midnight = Number(
    (
      await rowOf(
        "select extract(epoch from date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') * 1000 as ms",
      )
    ).ms,
  );
  const other = uuid();
  const first = await event({ viewer: other, watchedAgo: now.ms - midnight + 500, ago: 2 * HOUR });
  await event({
    viewer: other,
    play: first.play,
    watchedAgo: now.ms - midnight - 500,
    ago: 2 * HOUR - 1000,
    start: null,
  });
  await rollAll();
  await event({ ...first, watchedAgo: now.ms - midnight - 20, ago: HOUR });
  await rollAll();
  await oneDay([1, 1, 10_000]);
});

test("a play over midnight is one start, also when its beginning is counted last or it rests for half an hour", async () => {
  const { ms } = await rowOf(
    "select extract(epoch from date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') * 1000 as ms",
  );
  const midnight = Number(ms);
  const orders = [
    [
      [10_000, null],
      [-70_000, 400],
    ],
    [
      [-600_000, 400],
      [31 * 60_000, null],
    ],
  ];
  for (const [i, order] of orders.entries()) {
    const one = { viewer: uuid(), episode: ep(1 + i), play: ++plays.last };
    for (const [n, [at, start]] of order.entries()) {
      const watchedAgo = now.ms - (midnight + Number(at));
      await event({ ...one, start, watchedAgo, ago: HOUR * (2 - n) });
      await rollAll();
    }
  }
  const lines = (await days()).map((/** @type {any} */ d) => [d.starts, d.views, d.watched_ms]);
  assert.deepEqual(lines, [
    [1, 1, 10_000],
    [1, 1, 10_000],
  ]);
});

test("a long episode is engaged at 30 s, not at its half", async () => {
  now.drama = await newDrama(creator.id, { released: 6, durationMs: 300_000 });
  await event({ watched: 29_999 });
  await event({ watched: 30_000 });
  await rollAll();
  assert.equal((await days())[0].engaged, 1);
});

test("resends, unknown and unreleased episodes and the creator's own plays add nothing", async () => {
  const one = await event();
  await event(one); // the same minute
  await event({ ...one, ago: 30 * 60_000 }); // much later
  await event({ episode: uuid() });
  await event({ viewer: creator.id });
  const draft = await newDrama(creator.id, { released: 6, drafts: 1 });
  await event({ episode: draft.episodes[6].id });
  const never = await newDrama(creator.id, { released: 6, state: "draft" });
  // No statement takes the date back (0020), so this drama gets none by passing the triggers.
  await admin.query("set session_replication_role = replica");
  await admin.query("update app.dramas set published_at = null where id = $1", [never.id]);
  await admin.query("set session_replication_role = origin");
  await event({ episode: never.episodes[0].id });
  await rollAll();
  await oneDay([1, 1, 5000]);
});

test("a rerun and a full rebuild give the same rows; two workers at once count once", async () => {
  const people = Array.from({ length: 40 }, () => uuid());
  const share = await shareCode();
  for (const [i, viewer] of people.entries())
    for (const ago of [170, 100, 30])
      await event({
        viewer,
        ago: ago * 60_000,
        watched: 1000 * (i % 9),
        to: 1000 * i,
        start: 100 * i,
        stall: i,
        source: i % 2 === 1 ? "feed" : "search",
        region: i % 3 > 0 ? "UP" : "MH",
        cover: i % 2,
        share: i % 5 > 0 ? null : share,
      });
  await Promise.all([rollAll(), rollAll(), rollAll()]);
  const first = [
    await days(),
    await counts("region"),
    await counts("cover"),
    await counts("share"),
  ];
  await rollAll();
  assert.deepEqual(
    [await days(), await counts("region"), await counts("cover"), await counts("share")],
    first,
  );
  assert.equal(first[0][0].starts, 120);
  await admin.query("truncate app.watch_viewers, app.episode_days, app.day_counts");
  await admin.query("update app.watch_rolls set done_to = now() - interval '3 hours'");
  await rollAll();
  assert.deepEqual(
    [await days(), await counts("region"), await counts("cover"), await counts("share")],
    first,
  );
});

test("offline plays count once on the day they were made, up to 7 days back, however often they are sent", async () => {
  const ages = [0, 1, 2, 4, 5, 6.9];
  const sent = [];
  for (const age of ages)
    for (let i = 0; i < 3; i++)
      sent.push({
        id: uuid(),
        viewer: uuid(),
        play: ++plays.last,
        watchedAgo: age * 24 * HOUR + 2 * HOUR,
        ago: 2 * HOUR,
      });
  for (const e of sent) await event(e);
  await rollAll();
  /** @type {Record<string, number>} */
  const want = {};
  for (const e of sent) {
    const { d } = await rowOf(
      "select to_char(to_timestamp($1 / 1000.0) at time zone 'Asia/Kolkata', 'YYYY-MM-DD') d",
      [now.ms - e.watchedAgo],
    );
    want[String(d)] = (want[String(d)] ?? 0) + 1;
  }
  const got = async () =>
    Object.fromEntries((await days()).map((/** @type {any} */ r) => [r.day, r.views]));
  assert.deepEqual(await got(), want);
  for (const e of sent) await event({ ...e, ago: HOUR });
  await admin.query("truncate app.watch_events"); // the raw day is gone, the resend comes days later
  for (const e of sent) await event({ ...e, ago: HOUR / 2 });
  await rollAll();
  assert.deepEqual(await got(), want, "a lost answer sent again adds nothing");
  const { late } = await rowOf("select sum(late)::int as late from app.episode_days");
  assert.equal(late, 9, "plays that came more than 2 days late are said to be late");
});
