-- VD-609, VD-615 · What a creator chooses for the end of a drama, what came of it, and the numbers of the last hours.

-- VD-609.02 · The next drama is one that everyone can see. Another creator's is refused by the foreign key, the drama itself by the
-- check of 0020. A pick that is hidden later stays: the page passes over it until it is back.
create function app.guard_next() returns trigger language plpgsql set search_path = '' as $$
declare v_why text;
begin
  select case when d.held then 'held' when d.state <> 'published' then d.state when not d.listed then 'unlisted' end into v_why
    from app.dramas d where d.id = new.next_drama_id and d.owner_id = new.owner_id and d.id <> new.id;
  if v_why is not null then
    raise exception 'the next drama is not on show' using errcode = 'TR005', detail = json_build_object('path', 'next_drama_id', 'code', v_why)::text;
  end if;
  return new;
end $$;
create trigger guard_next before update of next_drama_id on app.dramas for each row
  when (session_user = 'app_user' and new.next_drama_id is distinct from old.next_drama_id) execute function app.guard_next();

-- VD-609.08 · What people watched next after a tap on the end card of drama_id. Its sights and taps stand in day_counts.
create table app.next_plays (
  day      date not null,
  drama_id uuid not null references app.dramas (id) on delete cascade,
  next_id  uuid not null references app.dramas (id) on delete cascade,
  plays    bigint not null default 0,
  primary key (day, drama_id, next_id)
);
create index next_plays_drama_idx on app.next_plays (drama_id, day);
create index next_plays_next_idx on app.next_plays (next_id);

-- VD-615.01, VD-615.08 · Views and watch time of an episode by minute, for two to three hours, and by hour of India, for three days.
-- The rollup writes a minute; when no play of an hour can still come in time, its minutes are folded into one row and leave.
-- viewers: up to ten people of that minute, as hashes; ten means ten or more.
create table app.live_minutes (
  at         timestamptz not null,
  episode_id uuid not null,
  drama_id   uuid not null,
  channel_id uuid not null,
  views      integer not null default 0,
  watched_ms bigint not null default 0,
  viewers    integer[] not null default '{}',
  primary key (at, episode_id)
) with (autovacuum_vacuum_scale_factor = 0.05, autovacuum_vacuum_insert_scale_factor = 0.05);
create index live_minutes_scope_idx on app.live_minutes (channel_id, drama_id, episode_id);
-- few_*: what fewer than ten people watched in the hour, in minutes that were nobody else's. It stands in no bar.
create table app.live_hours (
  at         timestamptz not null,
  episode_id uuid not null,
  drama_id   uuid not null,
  channel_id uuid not null,
  views      bigint not null,
  watched_ms bigint not null,
  few_views  bigint not null,
  few_ms     bigint not null,
  few        integer[] not null,
  primary key (at, episode_id)
);
create index live_hours_scope_idx on app.live_hours (channel_id, drama_id, episode_id);

-- VD-615.09 · The one rule for small groups: a sum carries what fewer than ten people watched beside it, and takes it in when the
-- parts together stand for ten. So no total minus its parts leaves fewer than ten people, whichever way they are added up.
create type app.live_sum as (views bigint, watched_ms bigint, few_views bigint, few_ms bigint, few integer[]);
create function app.ten_people(a integer[], b integer[]) returns integer[] language plpgsql immutable parallel safe set search_path = '' as $$
begin
  if cardinality(a) >= 10 or cardinality(b) = 0 then return a; end if;
  return array(select distinct x from unnest(a || b) x limit 10);
end $$;
create function app.live_add(s app.live_sum, p app.live_sum) returns app.live_sum language plpgsql immutable parallel safe set search_path = '' as $$
begin
  s.views := s.views + p.views; s.watched_ms := s.watched_ms + p.watched_ms;
  if cardinality(p.few) > 0 then
    s.few_views := s.few_views + p.few_views; s.few_ms := s.few_ms + p.few_ms; s.few := app.ten_people(s.few, p.few);
  end if;
  return s;
end $$;
create function app.live_told(s app.live_sum) returns app.live_sum language sql immutable parallel safe set search_path = '' as $$
  select case when cardinality(s.few) >= 10 then row(s.views + s.few_views, s.watched_ms + s.few_ms, 0, 0, '{}'::integer[])::app.live_sum else s end $$;
create aggregate app.together(app.live_sum) (sfunc = app.live_add, stype = app.live_sum, finalfunc = app.live_told, initcond = '(0,0,0,0,{})');

alter table app.next_plays   enable row level security; alter table app.next_plays   force row level security;
alter table app.live_minutes enable row level security; alter table app.live_minutes force row level security;
alter table app.live_hours   enable row level security; alter table app.live_hours   force row level security;
create policy next_plays_worker   on app.next_plays   for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy live_minutes_worker on app.live_minutes for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy live_hours_worker   on app.live_hours   for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy next_plays_studio on app.next_plays for select to app_user using (exists (select from app.dramas d where d.id = drama_id and app.may_studio(d.channel_id, 'numbers')));
-- The numbers of the last hours leave the database only through app.live_page, which keeps the rule for small groups.
create policy live_minutes_page on app.live_minutes for select to owner_migrator using (session_user = 'app_user');
create policy live_hours_page   on app.live_hours   for select to owner_migrator using (session_user = 'app_user');
create policy days_page         on app.episode_days for select to owner_migrator using (session_user = 'app_user');
create policy rolls_page        on app.watch_rolls  for select to owner_migrator using (session_user = 'app_user');
grant select, insert, update on app.next_plays to app_worker;
grant select, insert, update, delete on app.live_minutes to app_worker;
grant select, insert, delete on app.live_hours to app_worker;
grant select on app.next_plays to app_user;

-- VD-615 · The live page of a channel, or of one drama or one episode of it. Null: the caller may not read its numbers, or it is not
-- there. A bar is null when fewer than ten people stand behind it; it is 0 only when nobody at all watched in the whole hour or two
-- days, so an empty minute does not tell when a lonely viewer was there. What no bar shows is in the day.
create function app.live_page(p_channel uuid, p_drama uuid, p_episode uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_drama uuid := p_drama; v_end timestamptz; v_hour timestamptz; v_folded timestamptz; v_today date; v_page jsonb;
begin
  if not app.may_studio(p_channel, 'numbers') then return null; end if;
  if p_episode is not null then select e.drama_id into v_drama from app.episodes e where e.id = p_episode and e.drama_id = coalesce(p_drama, e.drama_id); end if;
  if coalesce(p_drama, p_episode) is not null and not exists (select from app.dramas d where d.id = v_drama and d.channel_id = p_channel) then return null; end if;
  select min(r.done_to) into v_end from app.watch_rolls r;
  v_hour := date_trunc('hour', v_end - interval '1 minute', 'Asia/Kolkata'); v_today := (v_end at time zone 'Asia/Kolkata')::date;
  select coalesce(max(h.at) + interval '1 hour', '-infinity') into v_folded from app.live_hours h;
  with minutes as materialized (
      select m.at, m.drama_id, m.episode_id, (case when cardinality(m.viewers) >= 10 then row(m.views, m.watched_ms, 0, 0, '{}') else row(0, 0, m.views, m.watched_ms, m.viewers) end)::app.live_sum as s
        from app.live_minutes m where m.channel_id = p_channel and (v_drama is null or m.drama_id = v_drama) and (p_episode is null or m.episode_id = p_episode)
          and m.at < v_end and m.at >= least(v_folded, v_end - interval '60 minutes')),
    hours as materialized (
      select h.at, h.drama_id, h.episode_id, row(h.views, h.watched_ms, h.few_views, h.few_ms, h.few)::app.live_sum as s
        from app.live_hours h where h.channel_id = p_channel and (v_drama is null or h.drama_id = v_drama) and (p_episode is null or h.episode_id = p_episode)
      union all
      select date_trunc('hour', m.at, 'Asia/Kolkata'), m.drama_id, m.episode_id, app.together(m.s) from minutes m where m.at >= v_folded group by 1, 2, 3),
    bars as materialized (
      select 'minutes' as kind, x.at, app.together(x.s) as s from (select m.at, app.together(m.s) as s from minutes m where m.at >= v_end - interval '60 minutes' group by m.at, m.drama_id) x group by x.at
      union all
      select 'hours', x.at, app.together(x.s) from (select h.at, app.together(h.s) as s from hours h group by h.at, h.drama_id) x group by x.at),
    -- When the hours without a bar stand for fewer than ten people, the day minus its bars would tell what they watched: the smallest bar goes too.
    told as (
      select b.*, (b.s).views + (b.s).watched_ms > 0 and not (b.kind = 'hours' and cardinality((app.together(b.s) over day).few) > 0
          and 1 = row_number() over (partition by b.kind, (b.at at time zone 'Asia/Kolkata')::date, (b.s).views + (b.s).watched_ms > 0 order by (b.s).views, b.at)) as shown
        from bars b window day as (partition by b.kind, (b.at at time zone 'Asia/Kolkata')::date)),
    series as (
      select w.kind, jsonb_build_object('from', min(t.at), 'views', jsonb_agg(case when b.shown then (b.s).views when w.quiet then 0 end order by t.at),
          'watched_ms', jsonb_agg(case when b.shown then (b.s).watched_ms when w.quiet then 0 end order by t.at)) as list
        from (select k.kind, k.first, k.last, k.step, not exists (select from bars b where b.kind = k.kind and b.at >= k.first) as quiet
          from (values ('minutes', v_end - interval '60 minutes', v_end - interval '1 minute', interval '1 minute'), ('hours', v_hour - interval '47 hours', v_hour, interval '1 hour')) k (kind, first, last, step)) w
        cross join lateral generate_series(w.first, w.last, w.step) t (at) left join told b on b.kind = w.kind and b.at = t.at group by w.kind),
    best as (
      select x.kind, jsonb_agg(jsonb_build_object('episode_id', x.episode_id, 'views', x.views, 'watched_ms', x.watched_ms) order by x.place) as list
        from (select g.kind, g.episode_id, (g.s).views, (g.s).watched_ms, row_number() over (partition by g.kind order by (g.s).views desc, e.number, g.drama_id) as place
          from (select 'minutes' as kind, m.drama_id, m.episode_id, app.together(m.s) as s from minutes m where m.at >= v_end - interval '60 minutes' group by 2, 3
            union all select 'hours', h.drama_id, h.episode_id, app.together(h.s) from hours h where h.at >= v_hour - interval '47 hours' group by 2, 3) g
          join app.episodes e on e.id = g.episode_id where (g.s).views > 0) x where x.place <= 10 group by x.kind),
    days as (
      select jsonb_agg(jsonb_build_object('day', d.day, 'views', d.views, 'watched_ms', d.watched_ms, 'removed', d.removed, 'live_views', l.views, 'live_watched_ms', l.watched_ms) order by d.day desc) as list
        from (select t.day::date as day, coalesce(sum(n.views), 0) as views, coalesce(sum(n.watched_ms), 0) as watched_ms, coalesce(sum(n.removed), 0) as removed
          from generate_series(v_today - 2, v_today, interval '1 day') t (day) left join app.episode_days n on n.day = t.day::date
            and n.drama_id = any (case when v_drama is null then array(select d.id from app.dramas d where d.channel_id = p_channel) else array[v_drama] end)
            and (p_episode is null or n.episode_id = p_episode) group by 1) d
        cross join lateral (select coalesce(sum((b.s).views + (b.s).few_views), 0) as views, coalesce(sum((b.s).watched_ms + (b.s).few_ms), 0) as watched_ms
          from bars b where b.kind = 'hours' and (b.at at time zone 'Asia/Kolkata')::date = d.day) l),
    hour as (select app.together(b.s) as s, count(*) as n from bars b where b.kind = 'minutes')
  select jsonb_build_object('ends_at', v_end, 'minutes', (select list from series where kind = 'minutes'), 'hours', (select list from series where kind = 'hours'),
      'hour', (select case when n = 0 or (s).views + (s).watched_ms > 0 then jsonb_build_object('views', (s).views, 'watched_ms', (s).watched_ms) end from hour),
      'best', jsonb_build_object('minutes', coalesce((select list from best where kind = 'minutes'), '[]'), 'hours', coalesce((select list from best where kind = 'hours'), '[]')),
      'days', (select list from days)) into v_page;
  return v_page;
end $$;
revoke all on function app.guard_next(), app.ten_people(integer[], integer[]), app.live_add(app.live_sum, app.live_sum), app.live_told(app.live_sum), app.together(app.live_sum),
  app.live_page(uuid, uuid, uuid) from public;
grant execute on function app.ten_people(integer[], integer[]), app.live_add(app.live_sum, app.live_sum), app.live_told(app.live_sum), app.together(app.live_sum) to app_worker;
grant execute on function app.live_page(uuid, uuid, uuid) to app_user;
