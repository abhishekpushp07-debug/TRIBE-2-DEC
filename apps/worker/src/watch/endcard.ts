// VD-609.08 (plan 07): what people watched next from the end card of a drama. A tap waits in the viewer's own row of that day for
// the first play that begins after it; when that play came from a card, it counts for the drama whose card it was. The sights and
// taps themselves are counted with the other signals. Runs before both statements of the rollup, whose rows say what is new.

const DAY = "(happened at time zone 'Asia/Kolkata')::date";
const MS = "(extract(epoch from happened) * 1000)::bigint";
/** `span` and `stateOf` are those of the rollup, which calls this. */
export const endings = (span: string, stateOf: (what: string) => string): string => `
with tapped as (
    select r.day, r.v, r.d, r.ms from (select ${DAY} as day, viewer_id as v, drama_id as d, ${MS} as ms, uuid_hash_extended(id, 0) as h
        from app.watch_signals where kind = 'card_tapped' and ${span}) r
      join app.dramas d on d.id = r.d and d.published_at is not null and d.owner_id <> r.v
        and not exists (select from app.watch_joins j where j.guest_id = r.v and j.account_id = d.owner_id)
      ${stateOf("r.day, r.v, r.d, 'card_tapped', ''")} where s.seen is null or (cardinality(s.seen) < 500 and r.h <> all (s.seen))),
  began as materialized (
    select ${DAY} as day, viewer_id as v, ${MS} as ms, source, episode_id as e from app.watch_events where start_ms is not null and ${span}),
  waiting as materialized (
    select day, v, d, ms from tapped
    union
    select w.day, w.viewer_id, w.subject_id, tap.ms from (select distinct day, v from began) b
      join app.watch_viewers w on w.day in (b.day, b.day - 1) and w.viewer_id = b.v and w.kind = 'tap' cross join unnest(w.plays) tap (ms)),
  answered as materialized (
    select t.*, p.source, p.next_id, row_number() over (partition by t.v, p.e, p.ms order by t.ms desc) as place
    from waiting t left join lateral (select b.source, b.e, b.ms, n.id as next_id from began b join app.episodes e on e.id = b.e
        join app.dramas n on n.id = e.drama_id and n.published_at is not null and n.owner_id <> b.v
      where b.v = t.v and b.ms >= t.ms order by b.ms limit 1) p on true),
  put as (
    insert into app.watch_viewers as s (day, viewer_id, subject_id, kind, n, plays)
    select day, v, d, 'tap', 0, coalesce(array_agg(ms) filter (where next_id is null), '{}') from answered group by 1, 2, 3
    on conflict (day, viewer_id, subject_id, kind, key) do update set plays = excluded.plays returning 1)
insert into app.next_plays as n (day, drama_id, next_id, plays)
  select day, d, next_id, count(*) from answered where place = 1 and source = 'next' and next_id <> d and (select count(*) from put) >= 0
  group by 1, 2, 3 order by 1, 2, 3
  on conflict (day, drama_id, next_id) do update set plays = n.plays + excluded.plays`;
