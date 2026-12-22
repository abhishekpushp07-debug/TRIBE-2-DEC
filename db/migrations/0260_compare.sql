-- VD-617 · Comparing dramas and episodes: what each brought in by the time since its release, kept for good, and when it was closed.

-- What an episode, and what its drama with all its episodes, brought in at hours 0 to 23 of the first day, then on the days of 24
-- hours that begin at hour 24, 48 … 648. The rollup writes these rows in the step that counts the day (0019), by the same rule, so
-- those of one thing add up to its day numbers. The India day is in the key: a day that is counted again can be counted again here.
create table app.age_counts (
  subject_id uuid     not null,                                              -- the episode or the drama
  hour       smallint not null check (hour between 0 and 648 and (hour < 24 or hour % 24 = 0)),
  day        date     not null,
  drama_id   uuid     not null references app.dramas (id) on delete cascade,
  starts     bigint   not null default 0,
  views      bigint   not null default 0,
  played_ms  bigint   not null default 0,
  finishes   bigint   not null default 0,
  primary key (subject_id, hour, day)
);
create index age_counts_drama_idx on app.age_counts (drama_id);

-- When a drama or an episode that was out could not be watched: hidden by its creator, held, removed, or its channel away. The
-- change itself writes it, whoever makes it. opened_at null: closed still.
create table app.closed_times (
  subject_id uuid        not null,
  closed_at  timestamptz not null default now(),
  opened_at  timestamptz check (opened_at >= closed_at),
  drama_id   uuid        not null references app.dramas (id) on delete cascade,
  primary key (subject_id, closed_at)
);
create index closed_times_drama_idx on app.closed_times (drama_id);
create function app.note_closed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.state = 'published' and not new.held then
    update app.closed_times set opened_at = now() where subject_id = new.id and opened_at is null;
  else
    insert into app.closed_times (subject_id, drama_id) values (new.id, coalesce(to_jsonb(new) ->> 'drama_id', new.id::text)::uuid)
      on conflict (subject_id, closed_at) do update set opened_at = null; -- closed, opened and closed again in one transaction
  end if;
  return null;
end $$;
revoke all on function app.note_closed() from public;
create trigger note_closed after update of state, held on app.dramas for each row
  when ((old.state = 'published' and not old.held) <> (new.state = 'published' and not new.held)) execute function app.note_closed();
create trigger note_closed after update of state, held on app.episodes for each row
  when ((old.state = 'published' and not old.held) <> (new.state = 'published' and not new.held)) execute function app.note_closed();

alter table app.age_counts   enable row level security; alter table app.age_counts   force row level security;
alter table app.closed_times enable row level security; alter table app.closed_times force row level security;
create policy age_counts_worker   on app.age_counts   for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy closed_times_worker on app.closed_times for select to app_worker using ((select app.worker_id()) is not null);
create policy closed_times_writer on app.closed_times for all to owner_migrator using (pg_trigger_depth() > 0) with check (pg_trigger_depth() > 0);
grant select, insert, update, delete on app.age_counts to app_worker;
grant select on app.closed_times to app_worker;

-- The Studio reads through these doors alone. Each asks for the right once and then reads by index: a policy would ask it again for
-- every one of 45,000 rows. They run as the migrator, for the API's login only.
create policy age_counts_studio   on app.age_counts   for select to owner_migrator using (session_user = 'app_user');
create policy closed_times_studio on app.closed_times for select to owner_migrator using (session_user = 'app_user');
create policy days_compared       on app.episode_days for select to owner_migrator using (session_user = 'app_user');
create policy rolls_compared      on app.watch_rolls  for select to owner_migrator using (session_user = 'app_user');

-- The day numbers of these dramas and episodes of one channel.
create function app.studio_days(p_channel uuid, p_ids uuid[], p_from date, p_to date)
  returns table (subject_id uuid, day date, starts bigint, views bigint, played_ms bigint, finishes bigint)
language sql stable security definer set search_path = '' as $$
  with mine as materialized (select d.id from app.dramas d where d.channel_id = p_channel and (select app.may_studio(p_channel, 'numbers')))
  select n.drama_id, n.day, sum(n.starts)::bigint, sum(n.views)::bigint, sum(n.played_ms)::bigint, sum(n.finishes)::bigint
    from app.episode_days n where n.drama_id in (select id from mine where id = any (p_ids)) and n.day between p_from and p_to group by 1, 2
  union all
  select n.episode_id, n.day, n.starts, n.views, n.played_ms, n.finishes
    from app.episode_days n where n.episode_id = any (p_ids) and n.drama_id in (select id from mine) and n.day between p_from and p_to $$;

-- Their steps since the release. people: at least so many watched in that hour of the first day. A drama's views count one person
-- once for each episode, so its people are the views of the episode that had most, among those that came out with it.
create function app.studio_ages(p_channel uuid, p_ids uuid[])
  returns table (subject_id uuid, hour smallint, starts bigint, views bigint, played_ms bigint, finishes bigint, people bigint)
language sql stable security definer set search_path = '' as $$
  with mine as materialized (select d.id, d.published_at from app.dramas d where d.channel_id = p_channel and (select app.may_studio(p_channel, 'numbers'))),
    most as (
      select x.drama_id, x.hour, max(x.views)::bigint as people
        from (select a.drama_id, a.subject_id, a.hour, sum(a.views) as views from app.age_counts a join mine m on m.id = a.drama_id join app.episodes e on e.id = a.subject_id
          where m.id = any (p_ids) and a.hour < 24 and e.published_at < m.published_at + interval '1 minute' group by 1, 2, 3) x group by 1, 2)
  select a.subject_id, a.hour, sum(a.starts)::bigint, sum(a.views)::bigint, sum(a.played_ms)::bigint, sum(a.finishes)::bigint,
      case when a.subject_id = a.drama_id then coalesce(p.people, 0) else sum(a.views)::bigint end
    from app.age_counts a left join most p on (p.drama_id, p.hour) = (a.subject_id, a.hour)
    where a.subject_id = any (p_ids) and a.drama_id in (select id from mine) group by a.subject_id, a.drama_id, a.hour, p.people $$;

-- When each was closed: an episode also while its drama was. Closings that meet are one.
create function app.studio_closed(p_channel uuid, p_ids uuid[]) returns table (subject_id uuid, closed_at timestamptz, opened_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select y.id, lower(away), upper(away)
    from (select x.id, range_agg(tstzrange(c.closed_at, c.opened_at)) as spans
        from (select d.id, d.id as cause from app.dramas d where d.id = any (p_ids)
          union all select e.id, unnest(array[e.id, e.drama_id]) from app.episodes e where e.id = any (p_ids)) x
        join app.closed_times c on c.subject_id = x.cause join app.dramas d on d.id = c.drama_id
        where d.channel_id = p_channel and (select app.may_studio(p_channel, 'numbers')) group by x.id) y, unnest(y.spans) away $$;

-- The moment up to which every play is counted that has arrived.
create function app.counted_to() returns timestamptz language sql stable security definer set search_path = '' as $$ select min(done_to) from app.watch_rolls $$;
revoke all on function app.studio_days(uuid, uuid[], date, date), app.studio_ages(uuid, uuid[]), app.studio_closed(uuid, uuid[]), app.counted_to() from public;
grant execute on function app.studio_days(uuid, uuid[], date, date), app.studio_ages(uuid, uuid[]), app.studio_closed(uuid, uuid[]), app.counted_to() to app_user;
