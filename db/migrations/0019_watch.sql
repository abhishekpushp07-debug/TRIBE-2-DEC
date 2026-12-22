-- VD phase 5 · Watching: one event path for resume, history, counts and ranking.
-- A viewer is an account id or a guest id, both proven by the signed viewer ticket the API checks without the database.
-- app.beacons() is the only writer: one call takes a batch from many viewers and commits it once.
create table app.watch_state (
  viewer_id   uuid not null,
  episode_id  uuid not null,
  position_ms integer not null check (position_ms >= 0),
  finished    boolean not null default false,
  seq         bigint not null,                                            -- the phone's clock in ms; the newest write wins
  removed     boolean not null default false,                             -- taken out of the history; only a newer beacon brings it back
  seen_at     timestamptz not null default now(),
  primary key (viewer_id, episode_id)
) with (fillfactor = 80);
-- No other index and no foreign key: an update then stays on its page. One viewer's rows are read by the key.

-- Raw events, one partition per India day, dropped whole after the rollup. No key, index or foreign key: this is the hot
-- path. The rollup removes resends (same id) and unknown episodes when it reads a day.
create table app.watch_events (
  day        date not null default (now() at time zone 'Asia/Kolkata')::date,
  at         timestamptz not null default now(),
  id         uuid not null,                                               -- the phone's beacon id; a resend repeats it
  viewer_id  uuid not null,
  episode_id uuid not null,
  watched_ms integer not null check (watched_ms between 0 and 900000),
  from_ms    integer not null check (from_ms >= 0),
  to_ms      integer not null check (to_ms >= 0),
  start_ms   integer check (start_ms between 0 and 120000),               -- tap to first frame, on a play's first beacon
  stall_ms   integer not null check (stall_ms between 0 and 900000),
  source     text not null check (source in ('feed', 'search', 'share', 'channel', 'next', 'list', 'alert', 'other')),
  outcome    text not null check (outcome in ('playing', 'finished', 'left', 'failed'))
) partition by range (day);
create table app.watch_events_rest partition of app.watch_events default;  -- a missing day partition never loses a beacon

create function app.watch_partition(p_day date) returns void language plpgsql security definer set search_path = '' as $$
declare v_name text := 'watch_events_' || to_char(p_day, 'YYYYMMDD');
begin
  if p_day not between current_date - 2 and current_date + 7 then raise exception 'day out of range' using errcode = '22023'; end if;
  if to_regclass('app.' || v_name) is null then
    execute format('create table app.%I partition of app.watch_events for values from (%L) to (%L)', v_name, p_day, p_day + 1);
    execute format('alter table app.%I enable row level security, force row level security', v_name);
    execute format('create policy closed on app.%I for select to app_worker using ((select app.worker_id()) is not null)', v_name);
  end if;
end $$;

-- Reads hide rows seen before cleared_at. paused is also a claim in the viewer ticket, so beacons need no lookup.
create table app.watch_settings (
  viewer_id  uuid primary key,
  paused     boolean not null default false,
  cleared_at timestamptz not null default '-infinity'
);

create table app.episode_days (
  day        date not null,
  episode_id uuid not null references app.episodes (id) on delete cascade,
  drama_id   uuid not null references app.dramas (id) on delete cascade,
  starts     bigint not null default 0,
  views      bigint not null default 0,                                   -- viewers of that day who watched at least 3 s
  watched_ms bigint not null default 0,
  finishes   bigint not null default 0,
  failures   bigint not null default 0,
  sources    jsonb not null default '{}'::jsonb,
  curve      integer[] not null default '{}',                             -- 100 buckets: viewers still there
  primary key (day, episode_id)
);
create index episode_days_drama_idx on app.episode_days (drama_id, day);
create index episode_days_episode_idx on app.episode_days (episode_id);

-- One batch from many viewers, one array per column. The API has checked every ticket and every bound; p_keep is false for
-- a viewer whose ticket says history is paused. A beacon older than the stored one never moves the position back.
create function app.beacons(p_viewer uuid[], p_episode uuid[], p_id uuid[], p_seq bigint[], p_watched integer[], p_from integer[], p_to integer[],
  p_start integer[], p_stall integer[], p_source text[], p_outcome text[], p_keep boolean[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if cardinality(p_id) > 5000 then raise exception 'batch too large' using errcode = '22023'; end if;
  insert into app.watch_events (id, viewer_id, episode_id, watched_ms, from_ms, to_ms, start_ms, stall_ms, source, outcome)
    select * from unnest(p_id, p_viewer, p_episode, p_watched, p_from, p_to, p_start, p_stall, p_source, p_outcome);
  insert into app.watch_state as ws (viewer_id, episode_id, position_ms, finished, seq)
    select distinct on (v, e) v, e, t, o = 'finished', q
      from unnest(p_viewer, p_episode, p_to, p_outcome, p_seq, p_keep) as x(v, e, t, o, q, k) where k and o <> 'failed'
      order by v, e, q desc
    on conflict (viewer_id, episode_id) do update
      set position_ms = excluded.position_ms, finished = ws.finished or excluded.finished, seq = excluded.seq, removed = false, seen_at = now()
      where excluded.seq > ws.seq;
end $$;

alter table app.watch_state       enable row level security; alter table app.watch_state       force row level security;
alter table app.watch_events      enable row level security; alter table app.watch_events      force row level security;
alter table app.watch_events_rest enable row level security; alter table app.watch_events_rest force row level security;
alter table app.watch_settings    enable row level security; alter table app.watch_settings    force row level security;
alter table app.episode_days      enable row level security; alter table app.episode_days      force row level security;
-- The viewer the ticket proved, bound for one transaction by the API (guest or account).
create function app.viewer_id() returns uuid language sql stable parallel safe set search_path = '' as $$
  select case when current_setting('try.viewer_id', true) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then current_setting('try.viewer_id', true)::uuid end $$;
create policy state_own    on app.watch_state    for all to app_user using (viewer_id = (select app.viewer_id())) with check (viewer_id = (select app.viewer_id()));
create policy settings_own on app.watch_settings for all to app_user using (viewer_id = (select app.viewer_id())) with check (viewer_id = (select app.viewer_id()));
create policy days_owner   on app.episode_days for select to app_user using (exists (select from app.dramas d where d.id = drama_id and d.owner_id = (select app.me())));
create policy state_worker    on app.watch_state    for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy events_worker   on app.watch_events   for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy rest_worker     on app.watch_events_rest for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy settings_worker on app.watch_settings for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy days_worker     on app.episode_days   for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
-- beacons() and viewer_merge() (0025) run as the migrator, which row security also binds: they may write only while called by
-- the API's own login.
create policy state_beacon    on app.watch_state    for all    to owner_migrator using (session_user = 'app_user') with check (session_user = 'app_user');
create policy settings_beacon on app.watch_settings for all to owner_migrator using (session_user = 'app_user') with check (session_user = 'app_user');
create policy events_beacon   on app.watch_events   for all    to owner_migrator using (session_user = 'app_user') with check (session_user = 'app_user');

revoke all on function app.beacons(uuid[], uuid[], uuid[], bigint[], integer[], integer[], integer[], integer[], integer[], text[], text[], boolean[]), app.watch_partition(date), app.viewer_id() from public;
grant execute on function app.beacons(uuid[], uuid[], uuid[], bigint[], integer[], integer[], integer[], integer[], integer[], text[], text[], boolean[]), app.viewer_id() to app_user;
grant execute on function app.watch_partition(date) to app_worker;
grant select, delete on app.watch_state to app_user;
grant select, insert, update on app.watch_settings to app_user;
grant select on app.episode_days to app_user;
grant select, insert, update, delete on app.watch_state, app.episode_days, app.watch_settings to app_worker;
grant select, delete on app.watch_events to app_worker;
