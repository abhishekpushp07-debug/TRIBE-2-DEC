// VD-612, VD-613: the one statement of a step of the walk, in parts that each use the parts before them. $1 to $2: what arrived in
// this time. $3: when the last step began. $4: no record from before this time can still come, so older visits and days may go.
// $5: the shard of the dramas. The planner knows nothing of what the parts hold, so none of them is joined to another: they are put
// together by union and group, and big tables are looked up row by row.

const inSpan = (
  row: string,
) => `${row}at >= $1::timestamptz and ${row}at < $2::timestamptz and ${row}day between
      ($1::timestamptz at time zone 'Asia/Kolkata')::date and ($2::timestamptz at time zone 'Asia/Kolkata')::date`;
const weekOf = (time: string) => `date_trunc('week', ${time} at time zone 'Asia/Kolkata')::date`;
const CLEARED = `select from app.watch_spans s where s.viewer_id = x.person and s.kind <> 'pause' and extract(epoch from x.stop) * 1000 >= s.from_ms
        and extract(epoch from x.stop) * 1000 < s.until_ms and (s.episodes is null or x.e = any (s.episodes))`;
const SOURCES = "array['feed', 'search', 'share', 'channel', 'next', 'list', 'alert', 'other']";
const SHARD = "select id from app.episodes where uuid_hash(drama_id) & 3 = $5";
const accountOf = (viewer: string) =>
  `coalesce((select j.account_id from app.watch_joins j where j.guest_id = ${viewer}), ${viewer}) as person`;
const TEAM =
  "select from app.drama_team t where t.drama_id = x.drama_id and t.account_id = x.person";

/** The facts of one day, as numbers of app.walkers.days: null when it is not so. */
const DONE_THAT_DAY = [
  "kind = 'finished' and number = after then 0",
  "kind in ('wall_tapped', 'tell_me') then number",
  "kind in ('wall_tapped', 'tell_me') then 900",
  `seconds is not null then 900 + array_position(${SOURCES}, source)`,
  `source in ('feed', 'search', 'channel') then 910 + array_position(${SOURCES}, source)`,
].map((rule) => `((day - date '2020-01-01') * 1000 + case when ${rule} end)`);

// A play counts when the rollup counted it, for more than a tap when its episode was watched for 3 s that day; near midnight it may
// stand on the day beside. A signal counts when the rollup counted its like. So the rules of who and what counts stand in the rollup alone. A wall is
// the one that stood when it was met. What somebody took out of the history is not looked at again.
const DEEDS = `
  raw as materialized (
    select viewer_id as v, episode_id as e, play, min(happened) at time zone 'Asia/Kolkata' as clock, max(happened) as stop,
      range_agg(int8range((extract(epoch from happened) - watched_ms / 1000.0)::bigint, extract(epoch from happened)::bigint + (watched_ms < 1000)::integer)) as seconds,
      (array_agg(source order by happened))[1] as source, (array_agg(first order by happened))[1] as first
    from app.watch_events where ${inSpan("")} and episode_id in (${SHARD}) group by 1, 2, 3),
  plays as materialized (
    select ${accountOf("r.v")}, e.drama_id, r.e, e.number, case when w.played_ms < 3000 then 'opened' when w.finishes > 0 then 'finished' else 'watched' end as kind,
      w.day, r.stop, r.source, case when w.played_ms >= 3000 then r.seconds end as seconds, case r.source when 'next' then coalesce(r.first, 'next') else r.source end as door
    from raw r join app.episodes e on e.id = r.e
      join lateral (select w.day, w.finishes, w.played_ms from app.watch_viewers w
        where w.day in ((r.clock - interval '2 hours')::date, r.clock::date, (r.clock + interval '30 minutes')::date)
          and w.viewer_id = r.v and w.subject_id = r.e and w.kind = 'play' and w.key = '' and r.play = any (w.plays) limit 1) w on true),
  asks as materialized (
    select ${accountOf("s.viewer_id")}, s.drama_id, s.episode_id as e, e.number, s.kind, w.day, s.happened as stop
    from app.watch_signals s join app.watch_viewers w on w.day = (s.happened at time zone 'Asia/Kolkata')::date
        and w.viewer_id = s.viewer_id and w.subject_id = s.drama_id and w.kind = s.kind and w.key = ''
      left join app.episodes e on e.id = s.episode_id and e.drama_id = s.drama_id
    where ${inSpan("s.")} and uuid_hash(s.drama_id) & 3 = $5 and s.kind in ('wall_seen', 'wall_tapped', 'tell_me')),
  deeds as materialized (
    select x.*, p.nth * 10 + case when kind = 'finished' and number = after then 1 when kind = 'wall_seen' then 2 when kind = 'wall_tapped' then 3
        when seconds is not null and number > after then 4 end as step,
      int4multirange(${DONE_THAT_DAY.map((fact) => `case when ${fact} is null then 'empty' else int4range(${fact}, ${fact} + 1) end`).join(", ")}) as days
    from (select * from plays union all select *, null, null, null from asks) x
      join lateral (select nth, after from app.wall_places p where p.drama_id = x.drama_id and (p.nth = 1 or p.since <= x.stop) order by nth desc limit 1) p on true
    where not exists (${TEAM}) and not exists (${CLEARED}))`;

// What is known already: the rows of these people, and those of guests who have signed in since and now belong to an account.
const KNOWN = `
  news as materialized (
    select drama_id, person, range_agg(int4range(number, number + 1)) filter (where seconds is not null) as seen,
      range_agg(int4range(step, step + 1)) filter (where step is not null) as wall, range_agg(days) as days
    from deeds group by 1, 2),
  joined as materialized (
    select w.*, w.ctid as place, j.account_id as person from app.watch_joins j join app.walkers w on w.viewer_id = j.guest_id
    where j.joined_ms >= extract(epoch from $3::timestamptz - interval '1 minute') * 1000 and uuid_hash(w.drama_id) & 3 = $5 for update of w),
  own as materialized (
    select w.*, w.viewer_id as person from (select drama_id, person from news union select drama_id, person from joined) t
      cross join lateral (select o.*, o.ctid as place from app.walkers o where o.drama_id = t.drama_id and o.viewer_id = t.person limit 1 for update) w),
  known as materialized (select * from own union all select * from joined)`;

const VISITS = `
  spots as (
    select drama_id, person, v.seconds, v.door from known, unnest(visits) v where upper(v.seconds) >= extract(epoch from $4::timestamptz)
    union all select drama_id, person, seconds, door from deeds where seconds is not null),
  apart as (
    select *, lower(seconds) > 1800 + max(upper(seconds)) over (partition by drama_id, person order by lower(seconds), upper(seconds) rows between unbounded preceding and 1 preceding) as fresh from spots),
  numbered as (select *, count(*) filter (where fresh) over (partition by drama_id, person order by lower(seconds), upper(seconds) rows unbounded preceding) as n from apart),
  visits as materialized (
    select drama_id, person, array_agg((seconds, door)::app.visit order by lower(seconds)) as visits
    from (select drama_id, person, range_agg(seconds) as seconds, (array_agg(door order by lower(seconds), door))[1] as door from numbered group by drama_id, person, n) v group by 1, 2)`;

const KEPT_DAYS =
  "int4multirange(int4range((($4::timestamptz at time zone 'Asia/Kolkata')::date - date '2020-01-01') * 1000, null))";
const MERGED = `
  merged as materialized (
    select x.drama_id, x.person, min(began) as began, (array_agg(door order by began, door) filter (where began is not null))[1] as door, coalesce(range_agg(seen), '{}') as seen,
      coalesce(range_agg(wall), '{}') as wall, coalesce(range_agg(days), '{}') * ${KEPT_DAYS} as days, coalesce(max(visits), '{}') as visits
    from (select drama_id, person, began, door, seen, wall, days, null::app.visit[] as visits from known
        union all select drama_id, person, null, null, seen, wall, days, null from news
        union all select drama_id, person, to_timestamp(lower(visits[1].seconds)), visits[1].door, null, null, null, visits from visits) x
    where not exists (${TEAM}) group by 1, 2),
  put as (
    insert into app.walkers as w (drama_id, viewer_id, began, door, seen, wall, days, visits)
      select drama_id, person, began, door, seen, wall, days, visits from merged
    on conflict (drama_id, viewer_id) do update set began = excluded.began, door = excluded.door, seen = excluded.seen, wall = excluded.wall, days = excluded.days, visits = excluded.visits),
  gone as (delete from app.walkers w using known x where w.ctid = x.place and (x.viewer_id <> x.person or exists (${TEAM}))),
  -- What each row gave goes, what it gives now comes.
  states as materialized (
    select -1 as sign, drama_id, viewer_id, began, door, seen, wall, days * ${KEPT_DAYS} as days, array(select v from unnest(visits) v where upper(v.seconds) >= extract(epoch from $4::timestamptz)) as visits from known
    union all select 1, drama_id, person, began, door, seen, wall, days, visits from merged)`;

const TOTALS = `
  facts as materialized (
    select sign, drama_id, viewer_id, day, date_trunc('week', day)::date as week, f
    from states, unnest(days) r, generate_series(lower(r), upper(r) - 1) code, lateral (select date '2020-01-01' + code / 1000 as day, code % 1000 as f) d),
  -- A run of episodes adds one where it begins and takes it away behind its end, so a hundred episodes cost as much as one.
  runs as materialized (
    select drama_id, ${weekOf("began")} as week, n, sum(sign * one) as people, sum(sign * two) as went_on, sum(sign * first) as started
    from states s, unnest(seen) r, lateral (values (lower(r), 1, 1, (lower(r) = lower(s.seen))::integer), (upper(r) - 1, 0, -1, 0), (upper(r), -1, 0, 0)) e (n, one, two, first)
    where began is not null group by 1, 2, 3 having (sum(sign * one), sum(sign * two), sum(sign * first)) <> (0, 0, 0)),
  weeks as (
    insert into app.walk_weeks as t (drama_id, week, started, people, went_on)
      select drama_id, week, sum(started), array_agg(people order by n), array_agg(went_on order by n)
      from (select drama_id, week, n, sum(started) as started, sum(sum(people)) over w as people, sum(sum(went_on)) over w as went_on
        from (select * from runs union all select drama_id, week, generate_series(1, max(n)), 0, 0, 0 from runs group by 1, 2) r
        group by 1, 2, 3 window w as (partition by drama_id, week order by n)) x
      group by 1, 2 order by 1, 2
    on conflict (drama_id, week) do update set started = t.started + excluded.started,
      people = app.add_counts(t.people, excluded.people), went_on = app.add_counts(t.went_on, excluded.went_on)),
  doors as (
    insert into app.door_weeks as t (drama_id, week, door, visits, seconds, people, brought, reached, viewers)
      select drama_id, week, door, sum(visits), sum(seconds), sum(people), sum(brought), sum(reached), sum(viewers)
      from (select drama_id, ${weekOf("to_timestamp(lower(v.seconds))")} as week, v.door, sign * count(*) as visits,
          sign * sum((select sum(upper(r) - lower(r)) from unnest(v.seconds) r)) as seconds, sign as people, 0 as brought, 0 as reached, 0 as viewers
          from states, unnest(visits) v group by sign, drama_id, viewer_id, 2, 3
        union all select drama_id, ${weekOf("began")}, door, 0, 0, 0, sign, sign * (seen @> 5)::integer, 0 from states where began is not null
        union all select drama_id, week, (${SOURCES})[f - 900], 0, 0, 0, 0, 0, sign from facts where f between 901 and 908 group by sign, drama_id, viewer_id, week, f) x
      group by 1, 2, 3 having (sum(visits), sum(seconds), sum(people), sum(brought), sum(reached), sum(viewers)) <> (0, 0, 0, 0, 0, 0) order by 1, 2, 3
    on conflict (drama_id, week, door) do update set visits = t.visits + excluded.visits, seconds = t.seconds + excluded.seconds, people = t.people + excluded.people,
      brought = t.brought + excluded.brought, reached = t.reached + excluded.reached, viewers = t.viewers + excluded.viewers),
  walls as (
    update app.wall_places p set finished = p.finished + x.finished, saw = p.saw + x.saw, tapped = p.tapped + x.tapped, opened = p.opened + x.opened
      from (select drama_id, code / 10 as nth, sum(sign * (code % 10 = 1)::integer) as finished, sum(sign * (code % 10 = 2)::integer) as saw,
          sum(sign * (code % 10 = 3)::integer) as tapped, sum(sign * (code % 10 = 4)::integer) as opened
        from states, unnest(wall) r, generate_series(lower(r), upper(r) - 1) code group by 1, 2) x
      where p.drama_id = x.drama_id and p.nth = x.nth and (x.finished, x.saw, x.tapped, x.opened) <> (0, 0, 0, 0))
insert into app.walk_days as t (drama_id, day, finished, asked, wishes, taps)
  select drama_id, day, coalesce(sum(n) filter (where f = 0), 0), coalesce(sum(n) filter (where f = 900), 0),
    coalesce(jsonb_object_agg(f, n) filter (where f between 1 and 500), '{}'), coalesce(jsonb_object_agg((${SOURCES})[f - 910], n) filter (where f > 910), '{}')
  from (select drama_id, day, f, sum(sign) as n from facts group by 1, 2, 3) x
  where n <> 0 group by 1, 2 order by 1, 2
  on conflict (drama_id, day) do update set finished = t.finished + excluded.finished, asked = t.asked + excluded.asked,
    wishes = app.add_sources(t.wishes, excluded.wishes), taps = app.add_sources(t.taps, excluded.taps)`;

export const WALK = `with ${[DEEDS, KNOWN, VISITS, MERGED, TOTALS].join(",")}`;
