// Watching and marks for the ranking's tests, planted in the tables where the rollup and the routes keep them.
import type { Row, Stage } from "./drama.ts";
import { force } from "./feed-world.ts";

export const clearWatching = (s: Stage): Promise<Row[]> =>
  s.seed(
    `truncate app.watch_viewers, app.day_counts, app.marks, app.hides, app.shares, app.reports, app.robots, app.trials,
       app.rank_days, app.rank_inputs, app.rank_runs`,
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
  /** Their ids were made on that day. */
  fresh?: boolean;
}
const TODAY = "(now() at time zone 'Asia/Kolkata')::date";
/** Viewer number `n`: nobody knows since when, or since that day. */
const idOf = (n: string, day = "0", fresh = "false") =>
  `(case when ${fresh} then lpad(to_hex((extract(epoch from now() + ${day} * interval '1 day') * 1000)::bigint), 12, '0') || '70008000'
    else '00000000000040008000' end || lpad((${n})::text, 12, '0'))::uuid`;
/** The dramas have the episodes already; each is 90 seconds long. */
export async function watch(s: Stage, crowds: readonly Crowd[]): Promise<void> {
  const rows = crowds.map((c) => ({
    day: 0,
    first: 1,
    on: 0,
    episodes: 2,
    share: 800,
    watched: 72_000,
    fresh: false,
    ...c,
  }));
  await s.seed(
    `insert into app.watch_viewers as w (day, viewer_id, subject_id, kind, n, watched_ms, played_ms)
     select ${TODAY} + x.day, ${idOf("v", "x.day", "x.fresh")}, e.id, 'play', 1, max(x.watched), max(x.share) * 90
     from json_to_recordset($1) as x(drama uuid, day int, first int, viewers int, "on" int, episodes int, share int, watched int, fresh boolean),
       generate_series(x.first, x.first + x.viewers - 1) v, generate_series(1, case when v - x.first < x."on" then x.episodes else 1 end) number
       join app.episodes e on e.number = number.number where e.drama_id = x.drama group by 1, 2, 3
     on conflict (day, viewer_id, subject_id, kind, key) do update set watched_ms = greatest(w.watched_ms, excluded.watched_ms), played_ms = greatest(w.played_ms, excluded.played_ms)`,
    [JSON.stringify(rows)],
  );
}

const MARKS: Readonly<Record<string, string>> = {
  like: "app.marks (account_id, target_id, kind) select v, $1::uuid, 'like'",
  follow: "app.marks (account_id, target_id, kind, alerts) select v, $1::uuid, 'follow', 'some'",
  hide: "app.hides (account_id, target_id, kind) select v, $1::uuid, 'drama'",
  share: `app.shares (link, viewer_id, target_id, counted)
    select translate(left(md5(v::text || $1::text), 10), 'ilou', 'xyzw'), v, $1::uuid, true`,
  report: `app.reports (receipt, submission_key, body_hash, reporter_id, case_id, target_kind, target_id, category, text)
    select 'R' || upper(translate(left(md5(v::text || $1::text), 16), 'ilou', 'xyzw')), 'test-' || v, repeat('a', 64), v, gen_random_uuid(), 'drama', $1::uuid, 'other', ''`,
};
/** The same viewers like, follow, share, hide or report a drama today. */
export async function mark(
  s: Stage,
  drama: string,
  { kind, first = 1, count }: { kind: string; first?: number; count: number },
): Promise<void> {
  await force(
    s,
    `insert into ${MARKS[kind] ?? ""} from (select ${idOf("n")} from generate_series($2::int, $2::int + $3::int - 1) n) x (v)`,
    [drama, first, count],
  );
}
