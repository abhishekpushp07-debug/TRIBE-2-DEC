// VD-913.04, VD-913.05: one closed minute split by seven ways, and by each way inside every value of another, so that a fault on one
// operator and one app version has a line of its own. A large crowd is read from a sample of its people, with the sums scaled up.
import type { Keeper } from "./days";
import { FAILED, PERSON, SPAN } from "./live-readings";
import { asWorker } from "./tx";

const WAYS = ["app", "net", "carrier", "region", "supplier", "phone"];
const NAMED = WAYS.map((way) => `'${way}:' || coalesce(${way}, 'unknown')`).join(", ");
const DRAMAS = 200;
/** People whose records are read for one minute. */
const SAMPLE = 50_000;

/** The last closed minute, unless it stands there already, and how many people one read record speaks for. */
const NEXT = `
select t.minute::text, (t.minute + interval '1 minute')::text as until, greatest(1, ceil(coalesce(v.value, 0) / ${SAMPLE}))::integer as every
  from (select date_trunc('minute', now() - interval '5 seconds') - interval '1 minute' as minute) t
    left join lateral (select value from app.live_figures where figure = 'viewers' order by minute desc limit 1) v on true
  where not exists (select from app.live_splits s where s.minute = t.minute and s.inside = '' and s.way = 'all')`;

const SUMS = ["people", "tries", "failed", "starts", "slow", "watched", "stalled"];
const sums = (of: (name: string) => string) =>
  SUMS.map((name) => `${of(name)} as ${name}`).join(", ");
// A person counts once in each split, with what the newest record says. A value is named when ten people stand behind it and those
// left over are none or ten at least: otherwise taking the named ones from the whole would show the few. For the same reason a value
// is only named inside another when it is named for everybody.
const SPLIT = `
insert into app.live_splits (minute, inside, way, value, people, tries, failed, starts, slow, watched_ms, stall_ms)
with plays as materialized (
    select coalesce(j.account_id, e.viewer_id) as person, play, o.drama_id as drama, ${WAYS.join(", ")}, max(happened) as last, max(start_ms) as start_ms,
      ${FAILED} as broke, sum(watched_ms) as watched_ms, sum(stall_ms) as stall_ms
    from app.watch_events e ${PERSON} left join app.episodes o on o.id = e.episode_id
    where ${SPAN} and uuid_hash(e.viewer_id) & 1048575 < 1048576 / $2::integer
    group by person, play, drama, ${WAYS.join(", ")}),
  top as materialized (select drama from plays where drama is not null group by drama order by count(*) desc, drama limit ${DRAMAS}),
  named as materialized (
    select *, row_number() over (partition by person order by last desc, play) = 1 as newest,
      array[${NAMED}, 'drama:' || case when drama in (select t.drama from top t) then drama::text else 'other' end] as ways from plays),
  cells as (
    select i.inside, w.way, count(*) filter (where newest) as people, count(*) filter (where start_ms is not null or broke) as tries,
      count(*) filter (where broke) as failed, count(start_ms) as starts, count(*) filter (where start_ms > 2000) as slow,
      sum(watched_ms) as watched, sum(stall_ms) as stalled
    from named n cross join lateral unnest(array_prepend('all:all', n.ways)) w (way) cross join lateral unnest(array_prepend('', n.ways)) i (inside)
    where split_part(i.inside, ':', 1) <> split_part(w.way, ':', 1) group by 1, 2),
  ranked as (
    select *, split_part(way, ':', 1) as kind, split_part(way, ':', 2) as value, coalesce(sum(people) over (partition by inside, split_part(way, ':', 1)
      order by way like '%:other', people desc, way rows between 1 following and unbounded following), 0) as left_over from cells),
  open as materialized (select way from ranked where inside = '' and people >= 10 and left_over not between 1 and 9 and value <> 'other'),
  shown as (
    select inside, kind, case when kind = 'all' or (people >= 10 and left_over not between 1 and 9 and way in (select o.way from open o)) then value else 'other' end as value, ${sums((s) => `sum(${s})`)}
    from ranked group by 1, 2, 3)
select $1::timestamptz - interval '1 minute', inside, kind, value, ${sums((s) => `${s} * $2::integer`)} from shown s
  where (inside = '' and kind = 'all') or (people >= 10 and (inside = '' or inside in (select o.way from open o)))
union all
select $1::timestamptz - interval '1 minute', '', 'all', 'all', 0, 0, 0, 0, 0, 0, 0 where not exists (select from plays)
on conflict do nothing`;

interface Next {
  minute: string;
  until: string;
  every: number;
}
/** Splits the last closed minute; `false` when it was done before. */
export async function splitMinute({ pool, worker }: Keeper): Promise<boolean> {
  return await asWorker(pool, worker, async (c) => {
    const [next] = (await c.query<Next>(NEXT)).rows;
    if (!next) return false;
    await c.query("set local enable_seqscan = off; set local work_mem = '64MB'");
    await c.query(SPLIT, [next.until, next.every]);
    return true;
  });
}

// Yesterday becomes one row a value once, when the India day is over.
const DAY = `
insert into app.live_days (day, way, value, people, tries, failed, starts, slow, watched_ms, stall_ms)
select day, way, value, people, tries, failed, starts, slow, watched_ms, stall_ms from (
  select t.day, s.way, s.value, max(s.people) as people, sum(s.tries) as tries, sum(s.failed) as failed, sum(s.starts) as starts, sum(s.slow) as slow,
    sum(s.watched_ms) as watched_ms, sum(s.stall_ms) as stall_ms, row_number() over (partition by s.way order by sum(s.people) desc, s.value) as place
  from (select (now() at time zone 'Asia/Kolkata')::date - 1 as day) t join app.live_splits s on s.inside = ''
    and s.minute >= t.day::timestamp at time zone 'Asia/Kolkata' and s.minute < (t.day + 1)::timestamp at time zone 'Asia/Kolkata'
  where not exists (select from app.live_days d where d.day = t.day) group by 1, 2, 3) x where place <= ${DRAMAS}
on conflict do nothing`;
const OLD = [
  "delete from app.live_splits where minute < now() - interval '14 days'",
  "delete from app.live_splits where minute between now() - interval '2 days' and now() - interval '2 hours' and inside <> ''",
  "delete from app.live_figures where minute < now() - interval '14 days'",
  "delete from app.live_calls where slot < now() - interval '2 hours'",
  "delete from app.live_days where day < now() - interval '366 days'",
  "delete from app.live_marks where at < now() - interval '366 days'",
  "delete from app.spend_days where day < now() - interval '366 days'",
];
/** Once an hour: the day that has ended, then what is older than it is kept. */
export async function keepLive({ pool, worker }: Keeper): Promise<void> {
  await asWorker(pool, worker, async (c) => {
    for (const sql of [DAY, ...OLD]) await c.query(sql);
  });
}
