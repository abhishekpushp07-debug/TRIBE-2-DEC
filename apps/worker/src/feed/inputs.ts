// VD-403, VD-420 (plan 07): from what each viewer did on a day to one row of inputs for each drama. The last three days are
// counted anew in every run, so late records come in; only rows that changed are written. Older days stay as they were counted,
// but for the dramas of viewers whom safety has taken out since (0116).
import type { PoolClient } from "pg";
import { FORMULA, type Inputs, score, trend } from "./score";
import { type Desk, inIndia, inTurn, indiaDay } from "./tx";

const MEASURES = ["viewers", "went_on", "shares", "hearts", "hides"];
/** People new that day weigh at most a quarter of the others: a fifth of the whole. */
const capped = (name: string) =>
  `round(known_${name} + fresh_${name} * least(1, known_viewers / greatest(1, 4 * fresh_viewers)), 3) as ${name}`;
const split = (name: string) =>
  `sum(${name}) filter (where not fresh) as known_${name}, sum(${name}) filter (where fresh) as fresh_${name}`;
const none = (name: string) =>
  `coalesce(known_${name}, 0)::numeric as known_${name}, coalesce(fresh_${name}, 0)::numeric as fresh_${name}`;
/** New: the id was made on that day or the day before, so none that is younger than 24 hours is missed. */
const fresh = (began: string) => `(${began} at time zone 'Asia/Kolkata')::date > day - 2`;
/** Who shared is forgotten after two days (0034), so a later count of such a day finds fewer hearts than there were. */
const kept = (name: string) =>
  name === "hearts"
    ? "case when $3::uuid[] is null and r.day < $1::date - 1 then greatest(r.hearts, excluded.hearts) else excluded.hearts end"
    : `excluded.${name}`;

/**
 * $1 is today in India, $2 the first day to count, $3 the dramas or null for all. Viewers and marks meet in groups and never in
 * a join: the planner cannot know how many there are, and one wrong guess would walk every viewer for every mark. What was
 * counted before and is not there any more becomes zero; a day whose records are gone altogether stays as it was.
 */
const FOLD = `
with kept as materialized (
    select day, viewer_id, drama_id, ${fresh("min(began)")} as fresh, max(number) > min(number) as went_on, sum(share) / 1000.0 as shares
    from app.viewer_days where watched_ms >= 3000 and day between $1::date - 7 and $1::date and ($3::uuid[] is null or drama_id = any ($3)) group by 1, 2, 3),
  marks as (
    select day, drama_id, kind, ${fresh("uuid_extract_timestamp(viewer_id)")} is true as fresh, bool_or(kind is null) over (partition by viewer_id, drama_id) as watched from (
      select viewer_id, drama_id, null::date as day, null::text as kind from kept
      union all
      select distinct viewer_id, drama_id, (made_at at time zone 'Asia/Kolkata')::date, kind from app.viewer_marks
      where made_at >= $2::date::timestamp at time zone 'Asia/Kolkata' and made_at < ($1::date + 1)::timestamp at time zone 'Asia/Kolkata'
        and ($3::uuid[] is null or drama_id = any ($3))) m),
  parts as (
    select day, drama_id, fresh, count(*) as viewers, count(*) filter (where went_on) as went_on, sum(shares) as shares, 0 as hearts, 0 as hides
    from kept where day >= $2::date group by 1, 2, 3
    union all
    select day, drama_id, fresh, 0, 0, 0, count(*) filter (where kind in ('like', 'follow', 'share')), count(*) filter (where kind in ('hide', 'report'))
    from marks where kind is not null and watched group by 1, 2, 3),
  counted as (
    select day, drama_id, ${MEASURES.map(capped).join(", ")}
    from (select day, drama_id, ${MEASURES.map(none).join(", ")}
      from (select day, drama_id, ${MEASURES.map(split).join(", ")} from parts group by 1, 2) s) n
    union all
    select day, drama_id, ${MEASURES.map(() => "0").join(", ")} from app.rank_days r
    where day between $2::date and $1::date and ($3::uuid[] is null or drama_id = any ($3)) and exists (select from app.watch_viewers w where w.day = r.day))
insert into app.rank_days as r (day, drama_id, ${MEASURES.join(", ")})
  select c.day, c.drama_id, ${MEASURES.map((name) => `sum(c.${name})`).join(", ")}
  from counted c join app.dramas d on d.id = c.drama_id group by 1, 2 order by 1, 2
  on conflict (day, drama_id) do update set (${MEASURES.join(", ")}) = (${MEASURES.map(kept).join(", ")})
  where (${MEASURES.map((name) => `r.${name}`).join(", ")}) is distinct from (${MEASURES.map(kept).join(", ")})`;

/** Notes that the viewers safety has marked are counted out now, and answers the dramas they watched in the days still at hand. */
const ROBOTS = `
with marked as (update app.robots set counted = true where not counted returning viewer_id),
  names as (select viewer_id from marked union select guest_id from app.watch_joins where account_id in (select viewer_id from marked))
select array_agg(distinct e.drama_id) as dramas
from names n cross join generate_series(0, 7) ago
  join app.watch_viewers w on w.day = $1::date - ago and w.viewer_id = n.viewer_id and w.kind = 'play' join app.episodes e on e.id = w.subject_id`;

const spans = [7, 28].flatMap((days) =>
  MEASURES.map((name) => ({
    column: `${name}_${days}`,
    sum: `coalesce(sum(r.${name}) filter (where r.day > $1::date - ${days}), 0)`,
  })),
);
const COLUMNS = [
  "language",
  "episodes",
  ...spans.map(({ column }) => column),
  "day_viewers",
  "usual_viewers",
  "seen_on",
];
const NUMBERS = COLUMNS.filter((name) => name !== "language" && name !== "seen_on");
/** The dramas whose inputs are not what is stored. $1 today, $2 the hour of the day, $3 the formula. */
const CHANGED = `
with sums as (
  select r.drama_id, d.language,
    (select count(*)::integer from app.episodes e where e.drama_id = r.drama_id and e.state = 'published' and not e.held) as episodes,
    ${spans.map(({ column, sum }) => `${sum} as ${column}`).join(", ")},
    round(coalesce(sum(r.viewers) filter (where r.day = $1::date), 0)
      + coalesce(sum(r.viewers) filter (where r.day = $1::date - 1), 0) * (24 - $2::integer) / 24, 3) as day_viewers,
    round(coalesce(sum(r.viewers) filter (where r.day between $1::date - 8 and $1::date - 2), 0)
      / nullif(greatest(0, least(7, $1::date - 1 - (d.published_at at time zone 'Asia/Kolkata')::date)), 0), 3) as usual_viewers,
    max(r.day) filter (where r.viewers > 0) as seen_on
  from app.rank_days r join app.dramas d on d.id = r.drama_id
  where r.day > $1::date - 28 and r.day <= $1::date group by r.drama_id, d.id)
select s.drama_id, s.language, s.seen_on::text, ${NUMBERS.map((name) => `s.${name}::float8`).join(", ")}
from sums s left join app.rank_inputs i on i.drama_id = s.drama_id
where (${COLUMNS.map((name) => `s.${name}`).join(", ")}, $3::integer) is distinct from (${COLUMNS.map((name) => `i.${name}`).join(", ")}, i.formula)`;

const STORED = [...COLUMNS, "formula", "score", "trend"].join(", ");
const SAVE = `insert into app.rank_inputs (drama_id, ${STORED})
  select drama_id, ${STORED} from json_populate_recordset(null::app.rank_inputs, $1)
  on conflict (drama_id) do update set (${STORED}) = (${STORED.replaceAll(/\w+/gu, "excluded.$&")})`;
/** Nobody has watched it for four weeks: it is as unknown as a new one. */
const FORGET = `delete from app.rank_inputs i
  where not exists (select from app.rank_days r where r.drama_id = i.drama_id and r.day > $1::date - 28 and r.day <= $1::date)`;
const OLD = "delete from app.rank_days where day < $1::date - 35";

interface Row extends Inputs {
  readonly drama_id: string;
}
const BATCH = 5_000;
async function save(client: PoolClient, rows: readonly Row[]): Promise<void> {
  for (let start = 0; start < rows.length; start += BATCH) {
    const scored = rows
      .slice(start, start + BATCH)
      .map((row) => ({ ...row, formula: FORMULA, score: score(row), trend: trend(row) }));
    await client.query(SAVE, [JSON.stringify(scored)]);
  }
}

const DAY_MS = 86_400_000;
const daysAgo = (now: Date, days: number) => indiaDay(new Date(now.getTime() - days * DAY_MS));
const NOTE = `insert into app.rank_runs values ('inputs', $1)
  on conflict (job) do update set counted_to = excluded.counted_to`;
/**
 * Counts the last days and brings the inputs of every drama they changed up to date. `now`: up to when the rollup has counted
 * (loop.ts), so that the numbers of a day never fall behind its hour. Answers how many inputs it wrote.
 */
export function refreshInputs(desk: Desk, now: Date): Promise<number> {
  const today = indiaDay(now);
  return inTurn(desk, "app.rank_inputs", async (client) => {
    const found = await client.query<{ dramas: string[] | null }>(ROBOTS, [today]);
    const dramas = found.rows[0]?.dramas;
    if (dramas) await client.query(FOLD, [today, daysAgo(now, 7), dramas]);
    await client.query(FOLD, [today, daysAgo(now, 2), null]);
    const { rows } = await client.query<Row>(CHANGED, [today, inIndia(now).getUTCHours(), FORMULA]);
    await save(client, rows);
    await client.query(FORGET, [today]);
    await client.query(OLD, [today]);
    await client.query(NOTE, [now]);
    return rows.length;
  });
}
