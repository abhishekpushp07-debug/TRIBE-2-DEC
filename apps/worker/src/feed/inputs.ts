// VD-403, VD-404, VD-420 (plan 07): from what each viewer did on a day to one row of inputs for each drama. The last three
// days are counted anew in every run, so late records come in and viewers taken out of the records leave; only rows that
// changed are written. Older days stay as they were counted.
import type { PoolClient } from "pg";
import { FORMULA, type Inputs, score, trend } from "./score";
import { type Desk, inIndia, inWorker, indiaDay } from "./tx";

/** How many trial places a viewer who swipes through 500 cards comes by (feed.ts in the API: 3 in 20). */
const TURNS = 75;
const LOCK = "select pg_try_advisory_xact_lock(hashtext('app.rank_inputs')) as mine";

const MEASURES = ["viewers", "went_on", "shares", "hearts", "hides"];
/** People seen for the first time that day weigh at most a quarter of those known before: a fifth of the whole. */
const capped = (name: string) =>
  `round(known_${name} + fresh_${name} * least(1, known_viewers / greatest(1, 4 * fresh_viewers)), 3) as ${name}`;
const split = (name: string) =>
  `sum(${name}) filter (where not fresh) as known_${name}, sum(${name}) filter (where fresh) as fresh_${name}`;
const none = (name: string) =>
  `coalesce(known_${name}, 0)::numeric as known_${name}, coalesce(fresh_${name}, 0)::numeric as fresh_${name}`;

/**
 * $1 is today in India, $2 the turns of a viewer. Viewers, marks and shows meet in groups and never in a join: the planner
 * cannot know how many there are, and one wrong guess would walk every viewer for every mark. What was counted before and is
 * not there any more becomes zero; a day whose records are gone altogether stays as it was.
 */
const FOLD = `
with kept as materialized (
    select *, min(day) over (partition by viewer_id) as since from (
      select day, viewer_id, drama_id, count(*) filter (where watched_ms >= 3000) as episodes, sum(share) / 1000.0 as shares
      from app.viewer_days where day between $1::date - 7 and $1::date group by 1, 2, 3 having max(watched_ms) >= 3000) k),
  marks as (
    select day, drama_id, kind, max(since) over (partition by viewer_id, drama_id) as since from (
      select viewer_id, drama_id, null::date as day, null::text as kind, since from kept
      union all
      select distinct viewer_id, drama_id, (made_at at time zone 'Asia/Kolkata')::date, kind, null::date from app.viewer_marks
      where made_at >= ($1::date - 2)::timestamp at time zone 'Asia/Kolkata' and made_at < ($1::date + 1)::timestamp at time zone 'Asia/Kolkata') m),
  parts as (
    select day, drama_id, day = since as fresh, count(*) as viewers, count(*) filter (where episodes > 1) as went_on,
      sum(shares) as shares, 0 as hearts, 0 as hides
    from kept where day >= $1::date - 2 group by 1, 2, 3
    union all
    select day, drama_id, day = since, 0, 0, 0, count(*) filter (where kind in ('like', 'follow', 'share')),
      count(*) filter (where kind in ('hide', 'report'))
    from marks where kind is not null and since is not null group by 1, 2, 3),
  pools as (
    select distinct on (language) language, cardinality(dramas) as size from app.feed_lists where kind = 'trial' order by language, version desc),
  counted as (
    select day, drama_id, ${MEASURES.map(capped).join(", ")}, 0 as shows
    from (select day, drama_id, ${MEASURES.map(none).join(", ")}
      from (select day, drama_id, ${MEASURES.map(split).join(", ")} from parts group by 1, 2) s) n
    union all
    select s.day, s.drama_id, ${MEASURES.map(() => "0").join(", ")}, count(distinct s.viewer_id)
    from app.viewer_shows s join app.dramas d on d.id = s.drama_id join pools p on p.language = d.language
    where s.day between $1::date - 2 and $1::date and app.trial_draw(s.viewer_id, s.drama_id) * p.size < $2 group by 1, 2
    union all
    select day, drama_id, ${MEASURES.map(() => "0").join(", ")}, 0 from app.rank_days where day between $1::date - 2 and $1::date and day in (select day from kept))
insert into app.rank_days as r (day, drama_id, ${MEASURES.join(", ")}, shows)
  select c.day, c.drama_id, ${MEASURES.map((name) => `sum(c.${name})`).join(", ")}, sum(c.shows)::integer
  from counted c join app.dramas d on d.id = c.drama_id group by 1, 2 order by 1, 2
  on conflict (day, drama_id) do update set (${MEASURES.join(", ")}, shows) = (${MEASURES.map((name) => `excluded.${name}`).join(", ")}, excluded.shows)
  where (r.*) is distinct from (excluded.*)`;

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
  "shows_28",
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
    sum(r.shows)::integer as shows_28,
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

/** Counts the last three days and brings the inputs of every drama they changed up to date. Answers how many it wrote. */
export function refreshInputs(desk: Desk, now: Date): Promise<number> {
  const today = indiaDay(now);
  return inWorker(desk, async (client) => {
    const { rows: lock } = await client.query<{ mine: boolean }>(LOCK);
    if (lock[0]?.mine !== true) return 0;
    await client.query(FOLD, [today, TURNS]);
    const { rows } = await client.query<Row>(CHANGED, [today, inIndia(now).getUTCHours(), FORMULA]);
    await save(client, rows);
    await client.query(FORGET, [today]);
    await client.query(OLD, [today]);
    return rows.length;
  });
}
