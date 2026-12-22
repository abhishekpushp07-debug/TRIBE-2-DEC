// app.beacons() as the API calls it, in bulk, and the day partitions behind it.
import { asApi, asWorker, type Json, type Row, rowOf, rowsOf, uuids } from "./drama-lab.ts";

// The arguments after viewer, episode, id, time and play, all the same for every row here.
const REST = [
  ["1000", "1000", "0", "1000", "200", "0"].map((v) => `${v}::int`),
  ["540::smallint", "null::smallint"],
  ["'feed'", "'feed'", "'playing'", "null", "'UP'", "'1.0.0'", "'4g'", "'mid'", "'cloudfront'"].map(
    (v) => `${v}::text`,
  ),
  "true",
  "null::int",
]
  .flat()
  .map((v) => `array_fill(${v}, $6::int[])`)
  .join(", ");
const SEND = `select app.beacons($1::uuid[], $2::uuid[], $3::uuid[], $4::bigint[], $5::bigint[], ${REST})`;
export const send = (
  n: number,
  at: number | number[] = Date.now(),
  { viewers = uuids(n), episodes = uuids(n) } = {},
): Promise<Row[]> =>
  asApi(SEND, [
    viewers,
    episodes,
    uuids(n),
    Array.isArray(at) ? at : Array(n).fill(at),
    Array.from({ length: n }, (_, i) => i),
    [n],
  ]);

export const RAW = ["watch_events", "watch_signals", "watch_cards"];
export const part = (table: string, day: string): string =>
  `app.${table}_${day.replaceAll("-", "")}`;
export const dropOne = (table: string, day: string): Promise<Row[]> =>
  asWorker("select app.watch_drop($1, $2::date)", [table, day]);
/** Raw rows of a day that is not today, put there by hand. */
export const raw = (day: string, n: number): Promise<Json> =>
  rowsOf(
    `insert into app.watch_events (day, happened, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, stall_ms, source, outcome)
     select $1, now(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 1, 1, 1, 0, 1, 0, 'feed', 'playing' from generate_series(1, $2::int)`,
    [day, n],
  );
export const count = async (table: string): Promise<number> =>
  Number((await rowOf(`select count(*) as n from ${table}`)).n);
export const exists = async (table: string): Promise<boolean> =>
  (await rowOf("select to_regclass($1) is not null as ok", [table])).ok;
export const states = (viewer: string): Promise<Json> =>
  rowsOf(
    "select episode_id, position_ms, seq::float8 from app.watch_state where viewer_id = $1 order by seq",
    [viewer],
  );
