// Watching, marks and shows for the ranking's tests, planted behind the three views the ranking reads (0041). The tables of
// other lanes may change their shape; what the ranking asks of them does not.
import type { Row, Stage } from "./drama.ts";

const STAND_INS = [
  "create table app.stand_days (day date, viewer_id uuid, drama_id uuid, number integer, watched_ms bigint, share integer)",
  "create table app.stand_marks (viewer_id uuid, drama_id uuid, kind text, made_at timestamptz)",
  "create table app.stand_shows (day date, viewer_id uuid, drama_id uuid)",
  "create or replace view app.viewer_days with (security_invoker = true) as select * from app.stand_days",
  "create or replace view app.viewer_marks with (security_invoker = true) as select * from app.stand_marks",
  "create or replace view app.viewer_shows with (security_invoker = true) as select * from app.stand_shows",
  "grant select on app.stand_days, app.stand_marks, app.stand_shows to app_worker",
];
/** In this disposable copy the three views read plain tables. */
export async function standIn(s: Stage): Promise<void> {
  for (const sql of STAND_INS) await s.seed(sql);
}
export const clearWatching = (s: Stage): Promise<Row[]> =>
  s.seed(
    "truncate app.stand_days, app.stand_marks, app.stand_shows, app.rank_days, app.rank_inputs",
  );

/** Viewers `first` to `first + viewers - 1` watch a drama on a day: `on` of them two episodes or more. */
export interface Crowd {
  drama: string;
  /** 0 is today, -1 yesterday. */
  day?: number;
  first?: number;
  viewers: number;
  on?: number;
  /** How many episodes those who go on see. */
  episodes?: number;
  /** Thousandths of each episode seen. */
  share?: number;
  watched?: number;
}
const TODAY = "(now() at time zone 'Asia/Kolkata')::date";
export async function watch(s: Stage, crowds: readonly Crowd[]): Promise<void> {
  const rows = crowds.map((c) => ({
    day: 0,
    first: 1,
    on: 0,
    episodes: 2,
    share: 800,
    watched: 72_000,
    ...c,
  }));
  await s.seed(
    `insert into app.stand_days select ${TODAY} + day, md5('v' || v)::uuid, drama, number, watched, share
     from json_to_recordset($1) as x(drama uuid, day int, first int, viewers int, "on" int, episodes int, share int, watched int),
       generate_series(first, first + viewers - 1) v, generate_series(1, case when v - first < "on" then episodes else 1 end) number`,
    [JSON.stringify(rows)],
  );
}
/** Viewers 1 to `count` are no strangers: each watched something else nine to seven days ago. */
export async function regulars(s: Stage, count: number): Promise<void> {
  await s.seed(
    `insert into app.stand_days select ${TODAY} + day, md5('v' || v)::uuid, gen_random_uuid(), 1, 60000, 600
     from generate_series(1, $1::int) v, generate_series(-9, -7) day`,
    [count],
  );
}
export async function mark(
  s: Stage,
  drama: string,
  { kind, first = 1, count }: { kind: string; first?: number; count: number },
): Promise<void> {
  await s.seed(
    `insert into app.stand_marks select md5('v' || v)::uuid, $1, $2, now() from generate_series($3::int, $3::int + $4::int - 1) v`,
    [drama, kind, first, count],
  );
}
