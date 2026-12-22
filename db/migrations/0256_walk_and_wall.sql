-- VD-612, VD-613 · How people walk through a drama, what its wall does and by which doors they come.
-- One row holds what is known of one person and one drama, as sets: adding a record twice, late or before an older one gives the
-- same row, and so does putting a guest's row and an account's together. Every number a creator reads is a sum over these rows. A
-- step of the walk (apps/worker/src/watch/walk.ts) adds what a row gives now and takes away what it gave before.

-- Plays with at most 30 minutes between them are one visit; its door is the source of its first play. seconds: those since 1970 in
-- which something was watched.
create type app.visit as (seconds int8multirange, door text);

create table app.walkers (
  drama_id  uuid not null,                                                -- no foreign key: a drama that was ever out is never deleted
  viewer_id uuid not null,                                                -- the account, or a guest who has not signed in
  began     timestamptz,                                                  -- the first visit, and its door; null: nothing watched yet
  door      text,
  seen      int4multirange not null default '{}',                         -- numbers of the episodes watched for 3 s
  wall      int4multirange not null default '{}',                         -- 10 times the place of the wall, and 1 finished the last free episode,
                                                                          -- 2 saw the lock, 3 tapped it, 4 watched behind it
  days      int4multirange not null default '{}',                         -- 1000 times the days since 2020, and 0 finished the last free episode,
                                                                          -- 1 to 500 tapped the lock of that episode or asked for it, 900 of any,
                                                                          -- 901 to 908 watched an episode opened from the feed, a search, a share, the
                                                                          -- channel's page, the episode before, a list, an alert or somewhere else,
                                                                          -- 911, 912, 914 opened one from the feed, a search, the channel's page, 0 s too
  visits    app.visit[] not null default '{}',                            -- days and visits go when no record of their week can still come
  primary key (drama_id, viewer_id)
) with (fillfactor = 80);
create index walkers_viewer_idx on app.walkers (viewer_id);

-- People who started a drama in one week, Monday to Sunday in India. The lists are by the number of the episode: how many watched
-- it, and how many of these watched the next one too, in any order.
create table app.walk_weeks (
  drama_id uuid not null references app.dramas (id) on delete cascade,
  week     date not null,
  started  integer not null,
  people   integer[] not null,
  went_on  integer[] not null,
  primary key (drama_id, week)
);
-- The wall stood after this episode from `since` until the next place. A person counts once at each place.
create table app.wall_places (
  drama_id uuid not null references app.dramas (id) on delete cascade,
  nth      smallint not null,
  after    integer not null,
  since    timestamptz not null,
  finished integer not null default 0,
  saw      integer not null default 0,
  tapped   integer not null default 0,
  opened   integer not null default 0,
  primary key (drama_id, nth)
);
-- What counts once for a person and a day. wishes: by the episode's number; taps: who opened an episode from a cover in the feed,
-- in a search or on the channel's page.
create table app.walk_days (
  drama_id uuid not null references app.dramas (id) on delete cascade,
  day      date not null,
  finished integer not null,
  asked    integer not null,
  wishes   jsonb not null,
  taps     jsonb not null,
  primary key (drama_id, day)
);
-- One week of one source: the visits that began with it and the seconds watched in them, the people it brought to the drama, and
-- who watched something from it.
create table app.door_weeks (
  drama_id   uuid not null references app.dramas (id) on delete cascade,
  week       date not null,
  door       text not null,
  visits     integer not null,
  seconds    bigint not null,
  people     integer not null,                                            -- who made these visits
  brought    integer not null,                                            -- whose first visit began so in this week
  reached    integer not null,                                            -- of these: watched episode 5
  viewers    integer not null,                                            -- who watched an episode opened from it, first or later in a visit
  primary key (drama_id, week, door)
);
-- One step at a time. done_to: what arrived before is walked. stepped_at: when the last step began.
create table app.walk_rolls (
  one        boolean primary key default true check (one),
  done_to    timestamptz not null,
  stepped_at timestamptz not null default now(),
  span_s     integer not null default 600 check (span_s between 60 and 86400)
);
insert into app.walk_rolls (done_to)
  select least(date_trunc('minute', now()), (select min(day) from app.watch_days() where name = 'watch_events')::timestamp at time zone 'Asia/Kolkata');

create function app.india_week(p_at timestamptz) returns date language sql immutable strict parallel safe set search_path = '' as $$
  select date_trunc('week', p_at at time zone 'Asia/Kolkata')::date $$;

-- Whose watching and tapping counts nowhere. Until VD-623 is joined, a drama's team is its owner.
create view app.drama_team with (security_invoker = true) as select id as drama_id, owner_id as account_id from app.dramas;

-- Before its release nobody has met the wall, so its first place moves with it.
create function app.note_wall() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or old.published_at is null then
    insert into app.wall_places (drama_id, nth, after, since) values (new.id, 1, new.free_episodes, now())
      on conflict (drama_id, nth) do update set after = excluded.after, since = excluded.since;
  elsif new.free_episodes <> old.free_episodes then
    insert into app.wall_places (drama_id, nth, after, since)
      select new.id, max(nth) + 1, new.free_episodes, now() from app.wall_places where drama_id = new.id;
  end if;
  return null;
end $$;
revoke all on function app.note_wall(), app.india_week(timestamptz) from public;
grant execute on function app.india_week(timestamptz) to app_worker;
create trigger note_wall after insert or update of free_episodes on app.dramas for each row execute function app.note_wall();
alter table app.dramas no force row level security;
insert into app.wall_places (drama_id, nth, after, since) select id, 1, free_episodes, coalesce(published_at, created_at) from app.dramas;
alter table app.dramas force row level security;

do $$ declare t text; begin
  foreach t in array array['walkers', 'walk_weeks', 'wall_places', 'walk_days', 'door_weeks', 'walk_rolls'] loop
    execute format('alter table app.%I enable row level security, force row level security', t);
    execute format('create policy worker on app.%I for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null)', t);
    execute format('grant select, insert, update, delete on app.%I to app_worker', t);
  end loop;
  foreach t in array array['walk_weeks', 'wall_places', 'walk_days', 'door_weeks'] loop
    execute format('create policy numbers on app.%I for select to app_user using (exists (select from app.dramas d where d.id = drama_id and app.may_studio(d.channel_id, ''numbers'')))', t);
    execute format('grant select on app.%I to app_user', t);
  end loop;
end $$;
create policy walked_to   on app.walk_rolls  for select to app_user using ((select app.me()) is not null);
create policy walked_drop on app.walk_rolls  for select to owner_migrator using (session_user = 'app_worker');
create policy wall_note   on app.wall_places for all to owner_migrator using (pg_trigger_depth() > 0) with check (pg_trigger_depth() > 0);
create policy walkers_erase on app.walkers for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
grant select on app.walk_rolls to app_user;
grant select on app.drama_team to app_worker;

alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, why) values ('walkers', 'viewer_id = $1', 0, 'which episodes of a drama somebody watched, for its totals');
alter table app.data_map force row level security;

-- As in 0025, and a day of raw records waits for the walk too.
create or replace function app.watch_drop(p_table text, p_day date) returns void language plpgsql security definer set search_path = '' set lock_timeout = '15ms' as $$
declare v_keep integer := case p_table when 'watch_viewers' then 8 when 'passes' then 1 else 3 end;
begin
  if not exists (select from app.day_tables() t where t = p_table) or p_day >= (now() at time zone 'Asia/Kolkata')::date - v_keep
      or (p_table <> 'passes' and (select min(done_to) from (select done_to from app.watch_rolls union all select done_to from app.walk_rolls) r)
        < (p_day + case p_table when 'watch_viewers' then 8 else 1 end)::timestamp at time zone 'Asia/Kolkata') then
    raise exception 'day still open' using errcode = '55000';
  end if;
  execute format('drop table if exists app.%I', p_table || '_' || to_char(p_day, 'YYYYMMDD'));
  if p_table = 'watch_viewers' then delete from app.watch_salts where day = p_day; end if;
end $$;
