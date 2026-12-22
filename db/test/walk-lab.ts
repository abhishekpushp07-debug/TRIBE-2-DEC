// The walk over raw records put there by hand, and the pages of numbers a creator reads: on top of the rollup's lab.
import { beforeEach } from "node:test";
import { admin, ask, boot, built, type Json, read, rowOf, rowsOf, worker } from "./drama-lab.ts";
import { creator, now, rollOnce } from "./roll-lab.ts";

const { walk } = await built("apps/worker/dist/src/watch/walk.js");
beforeEach(async () => {
  await admin.query(
    "truncate app.walkers, app.walk_weeks, app.walk_days, app.door_weeks, app.watch_joins, app.watch_spans",
  );
});

/**
 * Counts and walks the three hours that began `back` hours ago, again from their start: what was there before must not count
 * twice. What lies between two such spans is left out, or a test over weeks would count empty minutes for minutes.
 */
export async function walkAll(back = 3): Promise<void> {
  const from = "now() - make_interval(hours => $1)";
  await admin.query(`update app.watch_rolls set done_to = ${from}, span_s = 1800`, [back]);
  await admin.query(
    `update app.walk_rolls set done_to = ${from}, stepped_at = ${from}, span_s = 86400`,
    [back],
  );
  const open = `select min(done_to) < ${from} as more from app.watch_rolls`;
  while ((await rowOf(open, [back - 3])).more === true && (await rollOnce())) continue;
  while ((await walk(worker, "w-walk")) === true) continue;
}

/**
 * Plays by the thousand. `rows` gives for each its viewer, the number of its episode, how many minutes ago it ended, its source,
 * the source of its visit and the ms watched; 40 s are a whole episode.
 */
export const crowd = (rows: string): Promise<Json> =>
  rowsOf(
    `insert into app.watch_events (day, happened, at, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, start_ms, stall_ms, source, first, outcome)
    select (at at time zone 'Asia/Kolkata')::date, at, at, gen_random_uuid(), viewer, e.id, row_number() over (), watched, watched, 0, watched, 400, 0, source, first,
        case when watched >= 40000 then 'finished' else 'playing' end
      from (${rows}) r (viewer, number, minutes, source, first, watched) join app.episodes e on e.drama_id = $1 and e.number = r.number,
        lateral (select to_timestamp($2 / 1000.0) - minutes * interval '1 minute' as at) t`,
    [now.drama.id, now.ms],
  );
/** Signals by the thousand: `rows` gives for each its viewer, its kind, the number of the episode and how many minutes ago. */
export const signals = (rows: string): Promise<Json> =>
  rowsOf(
    `insert into app.watch_signals (day, happened, at, id, viewer_id, drama_id, episode_id, kind)
    select (at at time zone 'Asia/Kolkata')::date, at, at, gen_random_uuid(), viewer, e.drama_id, e.id, kind
      from (${rows}) r (viewer, kind, number, minutes) join app.episodes e on e.drama_id = $1 and e.number = r.number,
        lateral (select to_timestamp($2 / 1000.0) - minutes * interval '1 minute' as at) t`,
    [now.drama.id, now.ms],
  );
/** Everything that has arrived arrives once more. */
export async function resend(): Promise<void> {
  for (const table of ["watch_events", "watch_signals", "watch_cards"])
    await admin.query(`insert into app.${table} select * from app.${table}`);
}

export const api = await boot();
/** A page of this drama's numbers as its creator reads it: "walk", "interest?days=7". */
export const page = async (path: string): Promise<Json> =>
  read(
    await ask(api, `GET /api/v1/me/studio/dramas/${String(now.drama.id)}/${path}`, {
      who: creator,
    }),
  );

/** What is kept of this drama in one of the walk's tables. */
export const kept = (table: string, columns: string): Promise<Json> =>
  rowsOf(`select ${columns} from app.${table} where drama_id = $1 order by 1, 2`, [now.drama.id]);
