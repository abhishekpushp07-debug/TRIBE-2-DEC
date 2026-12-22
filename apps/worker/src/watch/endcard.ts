// VD-609.08 (plan 07): what people watched next from the end card of a drama. A tap waits in the viewer's own row of that day for
// the first play that begins after it; when that play came from a card, it counts for the drama whose card it was. The sights and
// taps themselves are counted with the other signals.

/** New taps begin to wait. Runs before the signals are counted, whose rows say which are new. `span` and `stateOf` are the rollup's. */
export const taps = (span: string, stateOf: (what: string) => string): string => `
insert into app.watch_viewers as w (day, viewer_id, subject_id, kind, n, plays)
  select r.day, r.v, r.d, 'tap', 0, array_agg(distinct r.ms) from (
      select (happened at time zone 'Asia/Kolkata')::date as day, viewer_id as v, drama_id as d, (extract(epoch from happened) * 1000)::bigint as ms, uuid_hash_extended(id, 0) as h
      from app.watch_signals where kind = 'card_tapped' and ${span}) r
    join app.dramas d on d.id = r.d and d.published_at is not null and d.owner_id <> r.v
      and not exists (select from app.watch_joins j where j.guest_id = r.v and j.account_id = d.owner_id)
    ${stateOf("r.day, r.v, r.d, 'card_tapped', ''")} where s.seen is null or (cardinality(s.seen) < 500 and r.h <> all (s.seen))
  group by 1, 2, 3 order by 1, 2, 3
  on conflict (day, viewer_id, subject_id, kind, key) do update set plays = w.plays || excluded.plays`;

/** A part of PLAYS: after opened, the plays that count for the first time. A play takes every tap before it, and counts for the last. */
export const FOLLOWED = `
  waiting as materialized (
    select w.day, w.viewer_id as v, w.subject_id as d, tap.ms from app.watch_viewers w cross join unnest(w.plays) tap (ms)
    where w.kind = 'tap' and w.plays <> '{}' and w.day >= (select min(day) from opened) - 1 and w.viewer_id in (select v from opened)),
  answered as materialized (
    select t.*, p.source, p.drama_id as next_id, row_number() over (partition by t.v, p.began order by t.ms desc) as place
    from waiting t cross join lateral (select * from opened o where o.v = t.v and (extract(epoch from o.began) * 1000)::bigint >= t.ms order by o.began limit 1) p),
  put_taps as (
    update app.watch_viewers w set plays = array(select ms from unnest(w.plays) ms where ms <> all (a.gone))
      from (select day, v, d, array_agg(ms) as gone from answered group by 1, 2, 3) a
      where (w.day, w.viewer_id, w.subject_id, w.kind, w.key) = (a.day, a.v, a.d, 'tap', '')),
  put_next as (
    insert into app.next_plays as n (day, drama_id, next_id, plays)
      select day, d, next_id, count(*) from answered where place = 1 and source = 'next' and next_id <> d group by 1, 2, 3 order by 1, 2, 3
    on conflict (day, drama_id, next_id) do update set plays = n.plays + excluded.plays),`;
