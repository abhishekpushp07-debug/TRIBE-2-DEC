-- VD-506 · A guest signs in: the guest's rows move to the account, the newest place wins, a finished episode stays finished.
-- The API has proved the guest by the ticket; the account is the bound actor, never an argument. The first account that joins a
-- guest keeps it: anyone else moves nothing ("taken"). A second call moves what came late. A paused account takes nothing in, and
-- nothing is thrown away: the phone may ask again when the pause has ended.
create function app.viewer_merge(p_guest uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select app.actor_id()); v_now bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint; v_moved integer;
begin
  if v_me is null or v_me = p_guest then raise exception 'no account to move to' using errcode = '22023'; end if;
  if exists (select from app.watch_spans where viewer_id = v_me and kind = 'pause' and from_ms <= v_now and until_ms > v_now)
    and not exists (select from app.watch_joins where guest_id = p_guest and account_id <> v_me) then return '{"moved": 0, "state": "paused"}'; end if;
  insert into app.watch_joins as j values (p_guest, v_me, v_now) on conflict (guest_id) do update set joined_ms = excluded.joined_ms where j.account_id = v_me;
  if not found then return '{"moved": 0, "state": "taken"}'; end if;
  with gone as (delete from app.watch_state where viewer_id = p_guest returning *),
    moved as (insert into app.watch_state as ws (viewer_id, episode_id, position_ms, finished, seq, seen_at)
      select v_me, episode_id, position_ms, finished, seq, seen_at from gone g
        where not exists (select from app.watch_spans s where s.viewer_id = v_me
          and g.seq >= s.from_ms and g.seq < s.until_ms and (s.episodes is null or g.episode_id = any (s.episodes)))
        order by episode_id
      on conflict (viewer_id, episode_id) do update set finished = ws.finished or excluded.finished,
        position_ms = case when excluded.seq > ws.seq then excluded.position_ms else ws.position_ms end,
        seq = greatest(ws.seq, excluded.seq), seen_at = greatest(ws.seen_at, excluded.seen_at) returning 1)
  select count(*) into v_moved from moved;
  -- What the guest paused, cleared or removed stays so for records that are still on their way.
  update app.watch_spans set viewer_id = v_me, until_ms = least(until_ms, v_now) where viewer_id = p_guest;
  return jsonb_build_object('moved', v_moved, 'state', 'joined');
end $$;
revoke all on function app.viewer_merge(uuid) from public;
grant execute on function app.viewer_merge(uuid) to app_user;

-- Every day partition there is, for the worker to choose from.
create function app.watch_days() returns table (name text, day date) language sql stable security definer set search_path = '' as $$
  select p.relname::text, to_date(right(c.relname, 8), 'YYYYMMDD') from pg_catalog.pg_inherits i join pg_catalog.pg_class c on c.oid = i.inhrelid join pg_catalog.pg_class p on p.oid = i.inhparent
    where p.relnamespace = 'app'::regnamespace and p.relname in (select app.day_tables()) and c.relname ~ '_[0-9]{8}$' $$;

-- VD-502 · The rollup's cursor: every raw event that arrived before done_to is counted, for the viewers of that shard. Several
-- workers may each take a shard. span_s is how much time one step reads; it grows and shrinks with the load. Put up again after a
-- step back, it begins at the oldest day that still has a partition: what waited is counted, and what was counted is known (0019).
create table app.watch_rolls (
  shard   smallint primary key check (shard between 0 and 7),
  done_to timestamptz not null,
  span_s  integer not null default 60 check (span_s between 5 and 1800)
);
insert into app.watch_rolls (shard, done_to)
  select n, least(date_trunc('minute', now()), (select min(day) from app.watch_days() where name = 'watch_events')::timestamp at time zone 'Asia/Kolkata') from generate_series(0, 7) n;

-- Day counts of a drama by share link, cover, state and first source, of its cards shown (by cover) and of each signal. n: starts,
-- or how often it came; viewers: how many people.
create table app.day_counts (
  day      date not null,
  drama_id uuid not null references app.dramas (id) on delete cascade,
  kind     text not null check (kind in ('share', 'cover', 'region', 'first', 'shown', 'wall_seen', 'wall_tapped', 'tell_me', 'card_seen', 'card_tapped', 'start_intent', 'comments_opened')),
  key      text not null default '',
  n        bigint not null default 0,
  viewers  bigint not null default 0,
  primary key (day, drama_id, kind, key)
);
create index day_counts_drama_idx on app.day_counts (drama_id, day);

alter table app.watch_rolls enable row level security; alter table app.watch_rolls force row level security;
alter table app.day_counts  enable row level security; alter table app.day_counts  force row level security;
create policy rolls_worker  on app.watch_rolls for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy rolls_drop    on app.watch_rolls for select to owner_migrator using (session_user = 'app_worker');
create policy counts_worker on app.day_counts for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy counts_owner  on app.day_counts for select to app_user using (exists (select from app.dramas d where d.id = drama_id and d.owner_id = (select app.me())));
grant select, update on app.watch_rolls to app_worker;
grant select, insert, update, delete on app.day_counts to app_worker;
grant select on app.day_counts to app_user;

-- A share code comes from a phone, so only one that the catalogue gave to this drama (0020) may have a line of its own: else one
-- person could fill the lines of a day with made-up codes. In a tree without that migration every code passes.
create function app.known_share(p_drama uuid, p_code text) returns boolean language plpgsql stable set search_path = '' as $$
begin
  if p_code is null then return false; end if;
  if to_regclass('app.share_codes') is null then return true; end if;
  return exists (select from app.share_codes where code = p_code and drama_id = p_drama);
end $$;
revoke all on function app.known_share(uuid, text) from public;
grant execute on function app.known_share(uuid, text) to app_worker;

-- Element by element; the shorter list counts as zeros.
create function app.add_counts(a integer[], b integer[]) returns integer[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(coalesce(x, 0) + coalesce(y, 0) order by i), '{}') from unnest(a, b) with ordinality t(x, y, i) $$;
create function app.add_sources(a jsonb, b jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_object_agg(k, n), '{}') from (select key as k, sum(value::bigint) as n
    from (select * from jsonb_each_text(a) union all select * from jsonb_each_text(b)) x group by key) y $$;
create aggregate app.join_lists(bigint[]) (sfunc = array_cat, stype = bigint[], initcond = '{}');
-- Buckets of the time to first frame: 0 to 100 are 100 ms wide, 101 to 210 are 1 s wide; 210 is also "never started".
create function app.start_hist(p_buckets integer[]) returns integer[] language sql immutable set search_path = '' as $$
  select array_agg(coalesce(n, 0) order by b) from generate_series(0, 210) b left join (select x as b, count(*)::integer as n from unnest(p_buckets) x group by x) c using (b) $$;
create function app.quantile_ms(p_hist integer[], p_part double precision) returns integer language sql immutable set search_path = '' as $$
  select case when b <= 100 then b * 100 else 10000 + (b - 100) * 1000 end::integer
    from (select i - 1 as b, sum(n) over (order by i) as run, sum(n) over () as total from unnest(p_hist) with ordinality t(n, i)) x
    where total > 0 and run >= ceil(p_part * total) order by b limit 1 $$;
-- For viewers whose furthest point moved from p_old to p_new: how many more are still there, in each of 100 buckets.
create function app.still_there(p_old integer[], p_new integer[]) returns integer[] language sql immutable set search_path = '' as $$
  select array_agg(n order by b) from (select b, (sum(coalesce(w, 0)) over (order by b desc))::integer as n
    from generate_series(1, 100) b left join (select r as b, sum(s) as w
      from (select unnest(p_new) as r, 1 as s union all select unnest(p_old), -1) m group by r) c using (b)) d $$;

-- A day of one table goes only when nothing needs it any more: raw rows 3 days after they arrived, the counting state 8 days after
-- it happened (offline plays count for 7), passes when they have ended; and never before the rollup has passed it. A drop needs
-- the parent table for itself for a moment; it gives up after 15 ms (55P03) and the worker tries again.
create function app.watch_drop(p_table text, p_day date) returns void language plpgsql security definer set search_path = '' set lock_timeout = '15ms' as $$
declare v_keep integer := case p_table when 'watch_viewers' then 8 when 'passes' then 1 else 3 end;
begin
  if not exists (select from app.day_tables() t where t = p_table) or p_day >= (now() at time zone 'Asia/Kolkata')::date - v_keep
      or (p_table <> 'passes' and (select min(done_to) from app.watch_rolls) < (p_day + case p_table when 'watch_viewers' then 8 else 1 end)::timestamp at time zone 'Asia/Kolkata') then
    raise exception 'day still open' using errcode = '55000';
  end if;
  execute format('drop table if exists app.%I', p_table || '_' || to_char(p_day, 'YYYYMMDD'));
  if p_table = 'watch_viewers' then delete from app.watch_salts where day = p_day; end if;
end $$;
revoke all on function app.watch_drop(text, date), app.watch_days(), app.add_counts(integer[], integer[]), app.add_sources(jsonb, jsonb), app.start_hist(integer[]),
  app.quantile_ms(integer[], double precision), app.still_there(integer[], integer[]), app.join_lists(bigint[]) from public;
grant execute on function app.watch_drop(text, date), app.watch_days(), app.add_counts(integer[], integer[]), app.add_sources(jsonb, jsonb), app.start_hist(integer[]),
  app.quantile_ms(integer[], double precision), app.still_there(integer[], integer[]), app.join_lists(bigint[]) to app_worker;
-- A creator reads start times from the own day numbers.
grant execute on function app.quantile_ms(integer[], double precision) to app_user;

-- The hourly sweep: a span or a join matters only as long as a record from its time can still come.
create index watch_spans_until_idx on app.watch_spans (until_ms);
create index watch_joins_joined_idx on app.watch_joins (joined_ms);
