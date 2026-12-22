// VD-613.01, VD-316.04, VD-610.01 at the count: the door of every view, those who left before the first picture beside the failures,
// and watch time as the seconds of picture that the phones sent.
import assert from "node:assert/strict";
import { test } from "node:test";
import { admin, newDrama, rowsOf, uuid, uuids } from "../../../db/test/drama-lab.ts";
import { creator, event, now, rollAll } from "../../../db/test/roll-lab.ts";

const DOORS = ["feed", "search", "share", "channel", "next", "list", "alert", "other"];
/** The same numbers at every run. */
function dice(/** @type {number} */ seed) {
  let x = seed;
  return (/** @type {number} */ below) => {
    x = (x * 1_103_515_245 + 12_345) % 2 ** 31;
    return Math.floor((x / 2 ** 31) * below);
  };
}
/** @typedef {{ viewer: string, episode: string, door: string, played: number, ago: number, play: number }} Play */

async function plant(/** @type {Play[]} */ plays) {
  const of = (/** @type {keyof Play} */ name) => plays.map((play) => play[name]);
  await admin.query(
    `insert into app.watch_events (day, happened, at, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, start_ms, stall_ms, source, outcome)
     select (t at time zone 'Asia/Kolkata')::date, t, t, gen_random_uuid(), v, e, p, ms, ms, 0, ms, 300, 0, s, 'playing'
     from (select to_timestamp(($1::bigint - ago) / 1000.0) as t, v, e, p, ms, s
       from unnest($2::bigint[], $3::uuid[], $4::uuid[], $5::bigint[], $6::integer[], $7::text[]) x (ago, v, e, p, ms, s)) y`,
    [now.ms, of("ago"), of("viewer"), of("episode"), of("play"), of("played"), of("door")],
  );
}
const dayOf = (/** @type {number} */ ms) => Math.floor((ms + 19_800_000) / 86_400_000);
/** By hand: a viewer's day on an episode is one view as soon as he has seen 3 s, through the door of the play that made them full. */
function viewsOf(/** @type {Play[]} */ plays) {
  /** @type {Map<string, number>} */
  const seen = new Map();
  /** @type {Map<string, Record<string, number>>} */
  const views = new Map();
  for (const { viewer, episode, door, played, ago } of plays.toSorted((a, b) => b.ago - a.ago)) {
    const key = [viewer, episode, dayOf(now.ms - ago)].join();
    const before = seen.get(key) ?? 0;
    seen.set(key, before + played);
    if (before >= 3000 || before + played < 3000) continue;
    const row = views.get(episode) ?? {};
    row[door] = (row[door] ?? 0) + 1;
    views.set(episode, row);
  }
  return views;
}

test("VD-613.01 50,000 plays from 8 doors: every view has one door, and they add up to the views of each episode, drama and channel", async () => {
  const second = await newDrama(creator.id, { released: 6, durationMs: 40_000 });
  const episodes = [...now.drama.episodes, ...second.episodes].map((x) => String(x.id));
  const roll = dice(7);
  const viewers = uuids(9000);
  /** @type {Play[]} */
  const plays = Array.from({ length: 50_000 }, (_, i) => ({
    viewer: viewers[roll(9000)] ?? "",
    episode: episodes[roll(12)] ?? "",
    // Some doors are used often and some hardly ever.
    door: DOORS[Math.min(roll(8), roll(8))] ?? "",
    played: 500 + roll(5000),
    ago: 200_000 + i * 100 + roll(90),
    play: i,
  }));
  for (let i = 0; i < 50_000; i += 10_000) await plant(plays.slice(i, i + 10_000));
  await rollAll();

  const views = viewsOf(plays);
  /** The doors of an episode over its days, as the numbers have them. */
  const rows = await rowsOf(`
    select episode_id, sum(n)::int as views, jsonb_object_agg(door, n) as doors from (
      select episode_id, key as door, sum(value::int)::int as n from app.episode_days, jsonb_each_text(sources) group by 1, 2) d group by 1`);
  assert.equal(rows.length, 12);
  for (const { episode_id: id, doors } of rows) assert.deepEqual(doors, views.get(id), "8 doors");
  const used = new Set(rows.flatMap((/** @type {any} */ row) => Object.keys(row.doors)));
  assert.deepEqual([...used].sort(), DOORS.toSorted());
  const sums = await rowsOf(
    `select sum(n)::int as doors, sum(views)::int as views from (select d.*, (select sum(value::int) from jsonb_each_text(sources)) as n from app.episode_days d) x
     join app.dramas m on m.id = x.drama_id group by grouping sets ((x.episode_id), (m.id), (m.channel_id))`,
  );
  assert.equal(sums.length, 15, "12 episodes, two dramas and their channel");
  for (const row of sums) assert.equal(row.doors, row.views);
});

test("VD-316.04 100 who left before the first picture and 100 failures: 100 and 100, each wait within 100 ms", async () => {
  const none = { start: null, watched: 0, to: 0 };
  /** @type {number[]} */
  const waits = Array.from({ length: 100 }, (_, i) => 200 + i * 78);
  for (const waited of waits) {
    await event({ ...none, waited, outcome: "left" });
    await event({ ...none, waited: 9000, outcome: "failed" });
  }
  await event({ outcome: "left" });
  await rollAll();
  const [row] = await rowsOf(
    "select failures::int, quit_hist, start_hist[211] as never, (select sum(n)::int from unnest(start_hist) n) as starts from app.episode_days",
  );
  assert.equal(row.failures, 100);
  const buckets = waits.map((ms) => Math.ceil(ms / 100));
  const wanted = Array.from({ length: 211 }, (_, b) => buckets.filter((x) => x === b).length);
  assert.deepEqual(row.quit_hist, wanted, "100 waits, each in its own 100 ms");
  assert.deepEqual(
    [row.starts, row.never],
    [101, 100],
    "no wait passes for a start, and he who left later is none of them",
  );
});

test("VD-610.01 the watch time of 500 plays is the sum of the seconds of picture in their records", async () => {
  const roll = dice(11);
  let picture = 0;
  /** @type {Play[]} */
  const plays = [];
  for (let play = 0; play < 500; play++) {
    const viewer = uuid();
    for (let part = 0; part < 4; part++) {
      const played = roll(10_000);
      picture += played;
      const ago = 300_000 + play * 1000 - part * 60_000 + 200_000;
      plays.push({ viewer, episode: now.drama.episodes[0].id, door: "feed", played, ago, play });
    }
  }
  await plant(plays);
  await rollAll();
  const [{ total }] = await rowsOf("select sum(played_ms)::int as total from app.episode_days");
  assert.equal(total, picture);
});
