// Raw watch rows by hand, the rollup over them, and the numbers that come out.
import { beforeEach } from "node:test";
import {
  admin,
  built,
  HOUR,
  type Json,
  newAccount,
  newDrama,
  type Row,
  rowsOf,
  uuid,
  worker,
} from "./drama-lab.ts";

const { roll } = await built("apps/worker/dist/src/watch/rollup.js");
export const creator = await newAccount();
/** The drama of the test that runs, and its clock. */
export const now: { drama: Json; ms: number } = { drama: null, ms: 0 };
/** The id of an episode of that drama by its number. */
export const ep = (number: number): string => String(now.drama.episodes[number - 1].id);

const restart = (hours = 3) =>
  admin.query(
    "update app.watch_rolls set done_to = now() - make_interval(hours => $1), span_s = 1800",
    [hours],
  );
beforeEach(async () => {
  now.ms = Date.now();
  await admin.query(
    "truncate app.watch_events, app.watch_signals, app.watch_cards, app.watch_viewers, app.episode_days, app.day_counts, app.live_minutes, app.live_hours, app.next_plays",
  );
  await restart();
  now.drama = await newDrama(creator.id, { released: 6, durationMs: 40_000 });
});

// The catalogue's table of share codes (0020), as far as the rollup reads it, while that migration is not in this tree.
await admin.query(`do $$ begin if to_regclass('app.share_codes') is null then
  create table app.share_codes (code text primary key default left(replace(gen_random_uuid()::text, '-', ''), 10), drama_id uuid not null, episode_id uuid,
    unique nulls not distinct (drama_id, episode_id));
  grant select on app.share_codes to app_worker; end if; end $$`);
/** The share code of the drama of this test, or of one of its episodes. */
export async function shareCode(episode: string | null = null): Promise<string> {
  const values = [now.drama.id, episode];
  await admin.query(
    "insert into app.share_codes (drama_id, episode_id) values ($1, $2) on conflict do nothing",
    values,
  );
  const [row] = await rowsOf(
    "select code from app.share_codes where drama_id = $1 and episode_id is not distinct from $2",
    values,
  );
  return String(row.code);
}

/** The number of the last play; each event is a play of its own unless it says otherwise. */
export const plays = { last: 0 };
const PLAIN = {
  /** Ms ago by arrival; `watchedAgo` says when it happened, the same when it is left out. */
  ago: HOUR,
  watched: 5000,
  from: 0,
  to: 5000,
  start: 400,
  stall: 0,
  source: "feed",
  first: "feed",
  outcome: "playing",
  share: null,
  cover: null,
  region: null,
};
export async function event(more: Row = {}): Promise<Row> {
  const e: Row = {
    ...PLAIN,
    id: uuid(),
    viewer: uuid(),
    episode: ep(1),
    play: ++plays.last,
    ...more,
  };
  e.watchedAgo ??= e.ago;
  e.played ??= e.watched;
  const fields = [
    "id",
    "viewer",
    "episode",
    "play",
    "watched",
    "played",
    "from",
    "to",
    "start",
    "stall",
    "source",
    "first",
    "outcome",
    "share",
    "cover",
    "region",
  ];
  await admin.query(
    `insert into app.watch_events (day, happened, at, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, start_ms, stall_ms, source, first, outcome, share, cover, region)
    values ((to_timestamp($2 / 1000.0) at time zone 'Asia/Kolkata')::date, to_timestamp($1 / 1000.0), to_timestamp($2 / 1000.0), $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
    [now.ms - e.watchedAgo, now.ms - e.ago, ...fields.map((field) => e[field])],
  );
  return e;
}

const NUMBERS = `select to_char(day, 'YYYY-MM-DD') as day, episode_id, starts::int, views::int, engaged::int, watched_ms::int, finishes::int, failures::int, sources, curve,
  app.quantile_ms(start_hist[1:210], 0.5) as start_p50_ms, app.quantile_ms(start_hist[1:210], 0.95) as start_p95_ms, stall_ms::int, played_ms::int, removed::int, late::int from app.episode_days order by day, episode_id`;
export const days = (): Promise<Json> => rowsOf(NUMBERS);
export const counts = async (kind: string): Promise<Json> =>
  (
    await rowsOf(
      "select key, n::int, viewers::int from app.day_counts where kind = $1 order by key",
      [kind],
    )
  ).map((r: Row) => [r.key, r.n, r.viewers]);
/** Reads the last hours again from the start: whatever was counted before must not be counted twice. */
export async function rollAll(hours = 3): Promise<void> {
  await restart(hours);
  let more = true;
  while (more) more = await roll(worker, "w-roll");
}
/** What the API stored a moment ago is moved back two minutes, so that its minute is closed, and then counted. */
export async function countNow(): Promise<void> {
  for (const table of ["watch_events", "watch_signals", "watch_cards"])
    await admin.query(
      `update app.${table} set at = at - interval '2 minutes' where at > now() - interval '1 minute'`,
    );
  await rollAll();
}
export const rollOnce = (): Promise<boolean> => roll(worker, "w-roll");
