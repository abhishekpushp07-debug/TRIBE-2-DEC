// VD-420.01, VD-403.03, VD-403.05 (plan 07): the ranking's inputs against a recount of the raw watch records, through the real
// rollup and the real view.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { Stage, only, outcome } from "../../../db/test/drama.ts";
import { channels, plant, times } from "../../../db/test/feed-world.ts";
import { refreshInputs } from "../dist/src/feed/inputs.js";
import { roll } from "../dist/src/watch/rollup.js";

const s = await Stage.open("feed_recount");
after(() => s.close());
const many = await channels(s, 20);
const dramas = await plant(
  s,
  times(1000, (i) => ({ channel: many[i % 20] ?? "", minutes: 60 * 24 * 30 + i })),
);
const refresh = () => refreshInputs({ pool: s.worker, worker: "w-1" }, new Date());

/** @typedef {{ day: number, viewer: string, drama: string, watched: number }} Watch */
/**
 * The records arrived five minutes ago, whatever day they were watched on, and the rollup counts them. Sixty after each other are of
 * one hour, from 8 to 19 o'clock, so that nobody watches for more than the sixty minutes that count of an hour.
 * @param {readonly Watch[]} rows
 */
async function add(rows) {
  await s.seed(
    `insert into app.watch_events (day, happened, at, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, stall_ms, source, outcome)
     select (came at time zone 'Asia/Kolkata')::date, (today - x.day + time '08:00' + interval '1 hour' * (x.n / 60 % 12)) at time zone 'Asia/Kolkata', came,
       gen_random_uuid(), x.viewer, e.id, x.n, x.watched, x.watched, 0, x.watched, 0, 'feed', 'left'
     from rows from (json_to_recordset($1) as (day int, viewer uuid, drama uuid, watched int)) with ordinality as x(day, viewer, drama, watched, n)
       join app.episodes e on e.drama_id = x.drama and e.number = 1,
       lateral (select now() - interval '5 minutes' as came, (now() at time zone 'Asia/Kolkata')::date as today) arrival`,
    [JSON.stringify(rows)],
  );
  await s.seed("update app.watch_rolls set done_to = now() - interval '10 minutes'");
  let more = true;
  while (more) more = await roll(s.worker, "w-1");
}
const viewers = times(60, (i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`);
/** 60 viewers who were all there six days ago, so none is a stranger, and 20,000 records of the last three days. @type {Watch[]} */
const raw = times(20_060, (i) => ({
  day: i < 60 ? 6 : i % 3,
  viewer: viewers[i % 60] ?? "",
  drama: dramas[(i * 7) % 1000] ?? "",
  watched: i < 60 ? 60_000 : (i * 977) % 95_000,
}));

/** People and episodes watched of each drama, counted by hand: 3 s or more on a day, and an episode of 90 s at most once. */
function recount() {
  /** @type {Map<string, number>} */
  const days = new Map();
  for (const { day, viewer, drama, watched } of raw.filter((row) => row.day < 6)) {
    const key = `${drama} ${viewer} ${day}`;
    days.set(key, (days.get(key) ?? 0) + watched);
  }
  const seen = [...days].filter(([, watched]) => watched >= 3000);
  return dramas.map((id) => {
    const mine = seen.filter(([key]) => key.startsWith(id));
    const shares = mine.map(([, watched]) => Math.min(1000, Math.floor(watched / 90)));
    return { id, viewers: mine.length, shares: shares.reduce((sum, one) => sum + one, 0) };
  });
}
const read = async () => {
  const rows = await s.seed(
    "select drama_id as id, viewers_7::float as viewers, (shares_7 * 1000)::float as shares from app.rank_inputs",
  );
  return rows.toSorted((a, b) => dramas.indexOf(a.id) - dramas.indexOf(b.id));
};

test("VD-420.01 the inputs equal a recount, twice the same, and a record two days late is added", async () => {
  await add(raw);
  await refresh();
  assert.deepEqual(await read(), recount());
  assert.equal(await refresh(), 0, "nothing changed, nothing written");
  const late = { day: 2, viewer: viewers[0] ?? "", drama: dramas[3] ?? "", watched: 90_000 };
  raw.push(late);
  await add([late]);
  assert.equal(await refresh(), 1);
  assert.deepEqual(await read(), recount());
});

test("VD-403.05 the creator's own plays are not there at all", async () => {
  const drama = dramas[4] ?? "";
  const owner = only(await s.seed("select owner_id as id from app.dramas where id = $1", [drama]));
  await add(times(200, () => ({ day: 0, viewer: owner.id, drama, watched: 90_000 })));
  assert.equal(await refresh(), 0);
});

test("the ranking's tables are closed to every caller of the API", async () => {
  for (const who of [null, await s.account(), await s.account()])
    for (const table of ["rank_days", "rank_inputs"])
      assert.equal(await outcome(s.as(who, `select * from app.${table}`)), "42501", table);
});

test("VD-403.03 10,000 full plays of one viewer on one day move a drama exactly as far as one play", async () => {
  const [often = "", once = ""] = await plant(
    s,
    times(2, (i) => ({ channel: many[i] ?? "" })),
  );
  const [fan = "", other = ""] = viewers.slice(1); // of the first one's hour nothing is left for a second drama
  await add(times(10_000, () => ({ day: 0, viewer: fan, drama: often, watched: 90_000 })));
  await add([{ day: 0, viewer: other, drama: once, watched: 90_000 }]);
  assert.equal(await refresh(), 2);
  const found = await s.seed(
    "select to_jsonb(r) - 'drama_id' as inputs from app.rank_inputs r where drama_id = any ($1)",
    [[often, once]],
  );
  assert.equal(found[0]?.inputs.viewers_7, 1);
  assert.ok(found[0].inputs.score > 0, "it has a score to move");
  assert.deepEqual(found[0].inputs, found[1]?.inputs);
});
