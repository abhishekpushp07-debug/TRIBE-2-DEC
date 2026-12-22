// VD-502, VD-507, VD-316, VD-317: raw watch records become day numbers, on the day each play happened. One step reads a span of
// closed time for one of eight shards of viewers, in one transaction with its cursor, so several workers share a peak. What was
// counted for a viewer is kept with the hashes of the records, so reading a span again, or a resend, adds nothing. What is left out
// or comes late has its line in app.watch_aside, once for each time it came.
import type { Pool, PoolClient } from "pg";
import { asWorker } from "./tx";

/** Records and time of one step: arrived in [$2, $3), viewers of shard $1. A partition holds one India day of arrival. */
const SPAN = `at >= $2 and at < $3 and uuid_hash(viewer_id) & 7 = $1
  and day between ($2::timestamptz at time zone 'Asia/Kolkata')::date and ($3::timestamptz at time zone 'Asia/Kolkata')::date`;
/** What is counted already for one row: `what` gives its day, viewer, subject, kind and key, in this order. */
const stateOf = (what: string) =>
  `left join lateral (select * from app.watch_viewers w where (w.day, w.viewer_id, w.subject_id, w.kind, w.key) = (${what}) limit 1) s on true`;

// A play belongs to the day of its first record: records of the first two hours look for their play on the day before, and those of
// the last half hour on the day after, for a beginning that is counted late or a resend that slipped over midnight. Plays after the tenth of a viewer on one episode
// and day are not counted. A viewer's time counts for at most ten times the episode, and for sixty minutes in one hour of the clock:
// who claims more gets the first sixty. The creator's own plays count nowhere. A view came through the door of the play that made its three
// seconds full, so the doors (sources) add up to the views.
const PLAYS = `
with raw as materialized (
    select day as arrived, (happened at time zone 'Asia/Kolkata')::date as day, (happened at time zone 'Asia/Kolkata')::time as clock, at - happened > interval '2 days' as late,
      happened, at, viewer_id as v, episode_id as e, play, uuid_hash_extended(id, 0) as h, watched_ms, played_ms, to_ms, start_ms, waited_ms, stall_ms, source, first, outcome, share, cover, region
    from app.watch_events where ${SPAN}),
  known as materialized (
    select e.id, e.drama_id, d.owner_id, coalesce(m.duration_ms, 0)::bigint as dur
    from app.episodes e join app.dramas d on d.id = e.drama_id left join app.media_assets m on m.id = e.media_id
    where e.id in (select e from raw) and e.published_at is not null and d.published_at is not null),
  placed as (
    select r.*, k.drama_id, k.dur, min(coalesce((select n.day from app.watch_viewers n where r.near is not null and n.day = r.near and n.viewer_id = r.v
        and n.subject_id = r.e and n.kind = 'play' and n.key = '' and r.play = any (n.plays) limit 1), r.day)) over (partition by r.v, r.e, r.play) as on_day
    from (select distinct on (v, e, play, h) *, case when clock < '02:00' then day - 1 when clock >= '23:30' then day + 1 end as near
        from raw order by v, e, play, h, at) r join known k on k.id = r.e and k.owner_id <> r.v),
  fresh as (
    select p.*, coalesce(cardinality(s.plays), 0) as p0, array_position(s.plays, p.play) as pos, coalesce(s.watched_ms, 0) as w0, coalesce(s.played_ms, 0) as y0,
      coalesce(s.reached, 0) as r0, coalesce(s.finishes, 0) as f0
    from placed p ${stateOf("p.on_day, p.v, p.e, 'play', ''")}
    where s.seen is null or (cardinality(s.seen) < 500 and p.h <> all (s.seen))),
  -- What each viewer claims in each hour of the clock; 3600001 stands for more than the hour has.
  hours as (
    insert into app.watch_viewers as s (day, viewer_id, subject_id, kind, key, n, watched_ms)
      select day, v, v, 'hour', extract(hour from clock)::text, 1, least(3600001, sum(watched_ms)) from fresh group by day, v, extract(hour from clock)
    on conflict (day, viewer_id, subject_id, kind, key) do update set watched_ms = least(3600001, s.watched_ms + excluded.watched_ms)
    returning day, viewer_id as v, key::integer as hour, watched_ms > 3600000 as is_over, coalesce(old.watched_ms, 0) as used),
  timed as materialized (
    select f.*, case when used is null then watched_ms
        else greatest(0, least(watched_ms, watched_ms + 3600000 - used - sum(watched_ms) over (partition by f.day, f.v, hour order by happened, play, h rows unbounded preceding))) end as real_ms
    from fresh f left join (select * from hours where is_over) o on o.day = f.day and o.v = f.v and hour = extract(hour from clock)),
  play as (
    select on_day, v, e, play, drama_id, dur, p0, w0, y0, r0, f0, pos, min(at) as came, max(start_ms) as start_ms, max(waited_ms) as waited_ms, bool_or(late) as late, bool_or(outcome = 'failed') as failed,
      bool_or(outcome = 'finished') as finished, sum(watched_ms) as claimed, sum(real_ms) as w, sum(case when real_ms < watched_ms then played_ms * real_ms / watched_ms else played_ms end) as y,
      max(to_ms) as far, sum(stall_ms) as stall, max(source) as source,
      max(first) as first, max(share) as share, max(cover) as cover, min(region collate "C") as region, array_agg(h) as ids -- a state before 'unknown'
    from timed group by on_day, v, e, play, drama_id, dur, p0, w0, y0, r0, f0, pos),
  ranked as materialized (
    select *, start_ms is null and claimed = 0 and (failed or waited_ms is not null) as never, y0 + sum(y) over (partition by on_day, v, e order by pos, came, play) as so_far,
      coalesce(pos, p0 + rank() over (partition by on_day, v, e, pos is null order by came, play)) as nth from play),
  per as materialized (
    select on_day as day, v, e, drama_id, w0, y0, r0, f0, case when dur > 0 then least(30000, dur / 2) else 30000 end as goal,
      count(*) filter (where pos is null and nth <= 10) as starts, count(*) filter (where pos is null and nth > 10 and (start_ms is not null or never)) as removed,
      count(*) filter (where pos is null and nth <= 10 and late) as late,
      least(case when dur > 0 then least(86400000, dur * 10) else 86400000 end, w0 + coalesce(sum(w) filter (where nth <= 10), 0))::integer as w1,
      least(case when dur > 0 then least(86400000, dur * 10) else 86400000 end, y0 + coalesce(sum(y) filter (where nth <= 10), 0))::integer as y1,
      greatest(r0, coalesce(max(case when dur > 0 then least(100, greatest(1, far * 100::bigint / dur)) else 0 end) filter (where nth <= 10 and not never), 0))::integer as r1,
      least(10, f0 + count(*) filter (where nth <= 10 and finished))::integer as f1,
      (array_agg(source order by nth) filter (where nth <= 10 and so_far >= 3000))[1] as door,
      count(*) filter (where nth <= 10 and failed) as failures, coalesce(sum(stall) filter (where nth <= 10), 0) as stall,
      coalesce(array_agg(play order by nth) filter (where pos is null and nth <= 10), '{}') as plays, app.join_lists(ids) as ids
    from ranked group by on_day, v, e, drama_id, dur, w0, y0, r0, f0),
  put as (
    insert into app.watch_viewers as s (day, viewer_id, subject_id, kind, n, finishes, watched_ms, played_ms, reached, plays, seen)
    select day, v, e, 'play', starts, f1, w1, y1, r1, plays, ids[1:500] from per
    on conflict (day, viewer_id, subject_id, kind, key) do update set n = s.n + excluded.n, finishes = excluded.finishes, watched_ms = excluded.watched_ms,
      played_ms = excluded.played_ms, reached = excluded.reached, plays = s.plays || excluded.plays, seen = (s.seen || excluded.seen)[1:500] returning 1),
  -- "never": no picture came. It failed, or he left before it ("quit"), and then the time he waited is counted apart.
  opened as materialized (select on_day as day, v, e, drama_id, first, case when app.known_share(drama_id, share) then share end as share, cover, region,
      never and not failed as quit, case when never and failed then 210 when took <= 10000 then (took + 99) / 100 else 100 + (took - 10000 + 999) / 1000 end as bucket
    from (select *, coalesce(start_ms, waited_ms) as took from ranked) r where pos is null and nth <= 10),
  marks as materialized (
    select o.day, o.v, o.drama_id, k.kind, k.key, count(*) as n from opened o,
      lateral (values ('share', o.share), ('cover', o.cover::text), ('region', o.region), ('first', o.first)) k (kind, key) where k.key is not null group by 1, 2, 3, 4, 5),
  -- One row a viewer and drama holds all its marks: a mark that is new to the viewer makes one more viewer of it.
  put_marks as (
    insert into app.watch_viewers as s (day, viewer_id, subject_id, kind, n, marks) select day, v, drama_id, 'marks', 1, array_agg(kind || ':' || key) from marks group by 1, 2, 3
    on conflict (day, viewer_id, subject_id, kind, key) do update set marks = case when cardinality(s.marks) > 200 then s.marks
      else s.marks || array(select m from unnest(excluded.marks) m where m <> all (s.marks)) end
    returning day, viewer_id as v, subject_id as drama_id, coalesce(old.marks, '{}') as had),
  keys as (
    select p.*, exists (select from app.day_counts c where c.day = p.day and c.drama_id = p.drama_id and c.kind = p.kind and c.key = p.key) as there
    from (select day, drama_id, kind, key, sum(n) as n, count(*) filter (where cardinality(had) <= 200 and kind || ':' || key <> all (had)) as viewers
      from marks join put_marks using (day, v, drama_id) group by 1, 2, 3, 4) p),
  -- At most 500 share codes a day get a line of their own for one drama; a drama has one code for itself and one an episode.
  counted as (
    insert into app.day_counts as c (day, drama_id, kind, key, n, viewers) select day, drama_id, kind, key, n, viewers
      from (select *, row_number() over (partition by day, drama_id, kind, there order by n desc, key) as place from keys) k
      where (kind <> 'share' or there or place + (select count(*) from app.day_counts x where x.day = k.day and x.drama_id = k.drama_id and x.kind = 'share') <= 500) order by day, drama_id, kind, key
    on conflict (day, drama_id, kind, key) do update set n = c.n + excluded.n, viewers = c.viewers + excluded.viewers),
  aside as (
    insert into app.watch_aside as a (day, shard, reason, records, watched_ms)
      select arrived, $1, reason, count(*), sum(ms) from (
        select arrived, 'over_hour' as reason, watched_ms - real_ms as ms from timed where real_ms < watched_ms
        union all select arrived, 'late', watched_ms from raw where day < arrived - 3
        union all select arrived, 'unknown', watched_ms from raw where not exists (select from known where id = e)) x group by arrived, reason
    on conflict (day, shard, reason) do update set records = a.records + excluded.records, watched_ms = a.watched_ms + excluded.watched_ms)
insert into app.episode_days as d (day, episode_id, drama_id, starts, views, engaged, removed, late, watched_ms, played_ms, finishes, failures, stall_ms, sources, curve, start_hist, quit_hist)
  select p.day, p.e, p.drama_id, p.starts, p.views, p.engaged, p.removed, p.late, p.watched, p.played, p.finishes, p.failures, p.stall, coalesce(p.sources, '{}'), p.curve, coalesce(o.hist, '{}'), coalesce(o.quits, '{}')
    from (select day, e, drama_id, sum(starts) as starts, count(*) filter (where y0 < 3000 and y1 >= 3000) as views, count(*) filter (where y0 < goal and y1 >= goal) as engaged,
          sum(removed) as removed, sum(late) as late, sum(w1 - w0) as watched, sum(y1 - y0) as played, sum(f1 - f0) as finishes, sum(failures) as failures, sum(stall) as stall,
          (select jsonb_object_agg(door, n) from (select door, count(*) as n from unnest(array_agg(p.door) filter (where y0 < 3000 and y1 >= 3000)) as door group by door) x) as sources,
          app.still_there(array_agg(r0), array_agg(r1)) as curve from per p group by day, e, drama_id) p
      left join (select day, e, app.start_hist(array_agg(bucket) filter (where bucket is not null and not quit)) as hist,
          case when count(bucket) filter (where quit) > 0 then app.start_hist(array_agg(bucket) filter (where bucket is not null and quit)) end as quits
          from opened group by day, e) o using (day, e)
    where (select count(*) from put) >= 0
  order by 1, 2
  on conflict (day, episode_id) do update set starts = d.starts + excluded.starts, views = d.views + excluded.views, engaged = d.engaged + excluded.engaged,
    removed = d.removed + excluded.removed, late = d.late + excluded.late, watched_ms = d.watched_ms + excluded.watched_ms, played_ms = d.played_ms + excluded.played_ms,
    finishes = d.finishes + excluded.finishes, failures = d.failures + excluded.failures, stall_ms = d.stall_ms + excluded.stall_ms,
    sources = app.add_sources(d.sources, excluded.sources), curve = app.add_counts(d.curve, excluded.curve),
    start_hist = app.add_counts(d.start_hist, excluded.start_hist), quit_hist = app.add_counts(d.quit_hist, excluded.quit_hist)`;

// Signals and cards shown: how often, and by how many people, for each drama. Those of its creator count nowhere, also when a guest
// sent them who has signed in as the creator since.
const SIGNALS = `
with raw as (
    select day, v, d, kind, key, h from (
      select (happened at time zone 'Asia/Kolkata')::date as day, viewer_id as v, drama_id as d, kind, '' as key, uuid_hash_extended(id, 0) as h from app.watch_signals where ${SPAN}
      union all
      select (happened at time zone 'Asia/Kolkata')::date, viewer_id, c.drama, 'shown', coalesce(c.cover::text, ''), uuid_hash_extended(id, 0)
        from app.watch_cards, unnest(dramas, covers) as c (drama, cover) where ${SPAN}) x group by 1, 2, 3, 4, 5, 6),
  fresh as (
    select r.*, s.seen is null as newly from raw r join app.dramas d on d.id = r.d and d.published_at is not null and d.owner_id <> r.v
        and not exists (select from app.watch_joins j where j.guest_id = r.v and j.account_id = d.owner_id)
      ${stateOf("r.day, r.v, r.d, r.kind, r.key")} where s.seen is null or (cardinality(s.seen) < 500 and r.h <> all (s.seen))),
  per as materialized (select day, v, d, kind, key, newly, count(*)::integer as n, array_agg(h) as ids from fresh group by 1, 2, 3, 4, 5, 6),
  put as (
    insert into app.watch_viewers as s (day, viewer_id, subject_id, kind, key, n, seen) select day, v, d, kind, key, n, ids[1:500] from per
    on conflict (day, viewer_id, subject_id, kind, key) do update set n = s.n + excluded.n, seen = (s.seen || excluded.seen)[1:500] returning 1)
insert into app.day_counts as c (day, drama_id, kind, key, n, viewers)
  select day, d, kind, key, sum(n), count(*) filter (where newly) from per where (select count(*) from put) >= 0 group by 1, 2, 3, 4 order by 1, 2, 3, 4
  on conflict (day, drama_id, kind, key) do update set n = c.n + excluded.n, viewers = c.viewers + excluded.viewers`;

// The API's own statements end within 5 seconds, so 10 seconds after a minute nothing of that minute can still be on its way.
const NEXT = `
select shard, done_to::text as "from", least(closed, done_to + make_interval(secs => span_s))::text as "to"
  from app.watch_rolls, (select date_trunc('minute', now() - interval '10 seconds') as closed) t
  where done_to < closed order by done_to, shard limit 1 for update of watch_rolls skip locked`;
// A step that was quick may read more next time, so that a worker that was away catches up; a slow one reads less.
const DONE = `
update app.watch_rolls set done_to = $2, span_s = case when took < 2 then least(1800, span_s * 2) when took > 10 then greatest(5, span_s / 2) else span_s end
  from (select extract(epoch from clock_timestamp() - now()) as took) t where shard = $1`;

interface Step {
  shard: number;
  from: string;
  to: string;
}
async function step(c: PoolClient): Promise<boolean> {
  const [next] = (await c.query<Step>(NEXT)).rows;
  if (!next) return false;
  // A partition that fills all day has no statistics worth trusting: read it by its time index, whatever the planner guesses. A
  // step sorts some ten thousand rows a few times, and does it in memory.
  await c.query("set local enable_seqscan = off; set local work_mem = '32MB'");
  for (const sql of [PLAYS, SIGNALS]) await c.query(sql, [next.shard, next.from, next.to]);
  await c.query(DONE, [next.shard, next.to]);
  return true;
}

/** Counts one span of one shard. False: nothing is closed that is not counted, or another worker is on it. */
export const roll = (pool: Pool, worker: string): Promise<boolean> => asWorker(pool, worker, step);

/** After a failure, a step that was too big is tried again at half its size. */
export async function rollLess(pool: Pool, worker: string): Promise<void> {
  await asWorker(pool, worker, (c) =>
    c.query(
      "update app.watch_rolls set span_s = greatest(5, span_s / 2) where done_to = (select min(done_to) from app.watch_rolls)",
    ),
  );
}
