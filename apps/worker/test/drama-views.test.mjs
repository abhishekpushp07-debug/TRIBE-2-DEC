// VD-507.01 and VD-502.04: the written rule as a table of plays with its answers, and the same records sent again and again.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  creator,
  days,
  ep,
  event,
  now,
  plays,
  rollAll,
  rollOnce,
} from "../../../db/test/roll-lab.ts";
import { admin, HOUR, newDrama, rowOf, uuid } from "../../../db/test/drama-lab.ts";

/** Milliseconds since India's day began. */
const { ms } = await rowOf(
  "select extract(epoch from now() - date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata') * 1000 as ms",
);
const today = Number(ms);
const DAY = 24 * HOUR;
/** `n` plays with these milliseconds of real time, by one person ("a") unless it says otherwise. */
const times = (/** @type {number} */ n, /** @type {number} */ watched, more = {}) =>
  Array.from({ length: n }, () => ({ watched, ...more }));
const crowd = (/** @type {number} */ n, /** @type {number} */ watched) =>
  Array.from({ length: n }, (_, i) => ({ watched, by: `${watched}-${i}` }));
/** One play in several records. @param {any[]} records */
const parts = (...records) => records.map((r, i) => ({ play: 1, start: i > 0 ? null : 400, ...r }));
const twice = { id: uuid(), play: 1, watched: 5000 };

// Starts: every play, at most 10 a person. Views: people who saw 3 s of that day. Engaged: of these, half the episode or 30 s.
/** @type {[what: string, records: any[], answer: number[]][]} */
const SHORT = [
  ["just under 3 s", times(1, 2999), [1, 0, 0]],
  ["3 s", times(1, 3000), [1, 1, 0]],
  ["just under half", times(1, 19_999), [1, 1, 0]],
  ["half", times(1, 20_000), [1, 1, 1]],
  ["the whole episode", times(1, 40_000, { outcome: "finished" }), [1, 1, 1]],
  ["3 s in two records", parts({ watched: 1500 }, { watched: 1500 }), [1, 1, 0]],
  ["half in three records", parts(...times(2, 7000), { watched: 6000 }), [1, 1, 1]],
  ["swiped away and opened again", times(2, 2000), [2, 1, 0]],
  ["two plays of one person", times(2, 5000), [2, 1, 0]],
  ["the ninth to the twelfth play", times(12, 1000), [10, 1, 0]],
  ["the same episode all evening", times(25, 4000), [10, 1, 1]],
  ["two people", crowd(2, 5000), [2, 2, 0]],
  ["five who stay and five who go", [...crowd(5, 2000), ...crowd(5, 25_000)], [10, 5, 5]],
  ["nothing but a failure", times(1, 0, { start: null, outcome: "failed" }), [1, 0, 0]],
  [
    "a failure, then it works",
    parts({ watched: 0, outcome: "failed" }, { start: 700, watched: 5000 }),
    [1, 1, 0],
  ],
  ["sent twice in a minute", [twice, twice], [1, 1, 0]],
  ["sent again an hour later", [{ ...twice, ago: 2 * HOUR }, twice], [1, 1, 0]],
  ["double speed, half the episode in 10 s", times(1, 10_000, { played: 20_000 }), [1, 1, 1]],
  ["double speed, 3 s of picture", times(1, 1500, { played: 3000 }), [1, 1, 0]],
  ["half speed, under 3 s of picture", times(1, 5000, { played: 2500 }), [1, 0, 0]],
  ["the creator's own", times(3, 30_000, { by: creator.id }), [0, 0, 0]],
  [
    "over midnight",
    parts(
      { watched: 10_000, watchedAgo: today + 5000 },
      { watched: 12_000, watchedAgo: today - 5000 },
    ),
    [1, 1, 1],
  ],
  [
    "the same person on two days",
    [{ watched: 5000 }, { watched: 5000, watchedAgo: DAY + today + HOUR }],
    [2, 2, 0],
  ],
  ["offline three days ago", times(1, 5000, { watchedAgo: 3 * DAY }), [1, 1, 0]],
  ["its first record was lost", times(1, 5000, { start: null }), [1, 1, 0]],
];
/** @type {typeof SHORT} */
const LONG = [
  ["just under 30 s of five minutes", times(1, 29_999), [1, 1, 0]],
  ["30 s of five minutes", times(1, 30_000), [1, 1, 1]],
  ["half of five minutes", times(1, 150_000), [1, 1, 1]],
  ["15 s twice", times(2, 15_000), [2, 1, 1]],
  [
    "moved to the end, 4 s seen",
    times(1, 4000, { from: 296_000, to: 300_000, outcome: "finished" }),
    [1, 1, 0],
  ],
];

/** Plays every pattern on an episode of its own. @param {typeof SHORT} table @param {number} durationMs */
async function playAll(table, durationMs) {
  now.drama = await newDrama(creator.id, { released: 25, durationMs });
  /** @type {Record<string, string>} */
  const episodes = {};
  for (const [i, [what, records]] of table.entries()) {
    const episode = ep(i + 1);
    episodes[episode] = what;
    const people = new Map([[creator.id, creator.id]]);
    for (const { by = "a", play = ++plays.last, ...record } of records) {
      const viewer = people.get(by) ?? uuid();
      people.set(by, viewer);
      await event({ viewer, episode, play, ...record });
    }
  }
  return episodes;
}

test("30 patterns of plays, one of them over midnight: starts, views and engaged views equal the written answer in each", async () => {
  const names = { ...(await playAll(SHORT, 40_000)), ...(await playAll(LONG, 300_000)) };
  const want = Object.fromEntries([...SHORT, ...LONG].map(([what, , answer]) => [what, answer]));
  assert.equal(Object.keys(want).length, 30);
  await rollAll();
  /** @type {Record<string, number[]>} */
  const got = Object.fromEntries(Object.keys(want).map((what) => [what, [0, 0, 0]]));
  for (const d of await days()) {
    const sum = got[names[d.episode_id] ?? ""] ?? [];
    for (const [i, n] of [d.starts, d.views, d.engaged].entries())
      sum[i] = Number(sum[i]) + Number(n);
  }
  assert.deepEqual(got, want);
});

/** Counts the hours that began this many hours ago: 8 shards, half an hour a step. @param {number[]} ago */
async function rollHours(...ago) {
  for (const hours of ago) {
    await admin.query(
      "update app.watch_rolls set done_to = date_trunc('minute', now()) - make_interval(hours => $1), span_s = 1800",
      [hours],
    );
    for (let i = 0; i < 16; i++) await rollOnce();
  }
}

test("1,000 records, each sent five times over two days, count like a run that sent each once", async () => {
  const people = Array.from({ length: 250 }, () => uuid());
  for (let i = 0; i < 1000; i++) {
    const play = i % 500; // every play comes in two records
    const who = { viewer: people[play % 250], episode: ep(1 + (play % 3)), play };
    const start = i < 500 ? i : null;
    await event({ ...who, start, watched: 37 * (i % 400), ago: 49 * HOUR - i * 1000 });
  }
  await rollHours(49);
  const once = await days();
  await admin.query("truncate app.watch_viewers, app.episode_days, app.day_counts");
  const list =
    "happened, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, start_ms, stall_ms, source, first, outcome";
  await admin.query(`insert into app.watch_events (day, at, ${list}) select ((at + later) at time zone 'Asia/Kolkata')::date, at + later, ${list}
    from app.watch_events, unnest('{20 seconds, 7 minutes, 24 hours, 48 hours}'::interval[]) later`);
  assert.equal((await rowOf("select count(*)::int as n from app.watch_events")).n, 5000);
  await rollHours(49, 25, 1);
  assert.deepEqual(await days(), once);
  const count = { starts: 0 };
  for (const d of once) count.starts += Number(d.starts);
  assert.equal(count.starts, 500);
});
