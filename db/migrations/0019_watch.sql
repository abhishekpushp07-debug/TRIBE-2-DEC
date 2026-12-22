-- VD phase 5 · Watching: one event path for resume, history, counts and ranking.
-- A viewer is an account id or a guest id, both proven by the signed viewer ticket the API checks without the database.
-- app.beacons(), app.signals() and app.cards() are the only writers: one call takes a batch from many viewers and commits it once.
-- Times come from the phone, corrected by the API with the phone's own send time.
create table app.watch_state (
  viewer_id   uuid not null,
  episode_id  uuid not null,
  position_ms integer not null check (position_ms >= 0),
  finished    boolean not null default false,
  seq         bigint not null,                                            -- when it was watched, in ms; the newest watch wins
  seen_at     timestamptz not null default now(),
  primary key (viewer_id, episode_id)
) with (fillfactor = 80);
-- No other index and no foreign key: an update then stays on its page. One viewer's rows are read by the key.

-- Times whose records are not kept in a history: a pause (until_ms open while it lasts), a cleared span, a removed episode or
-- drama. The batch write reads them, so they hold at once on every phone and for records that come days late.
create table app.watch_spans (
  id        uuid primary key default uuidv7(),
  viewer_id uuid not null,
  kind      text not null check (kind in ('pause', 'clear', 'remove')),
  from_ms   bigint not null,
  until_ms  bigint not null,
  episodes  uuid[] check ((kind = 'remove') = (episodes is not null))     -- null: every episode
);
create index watch_spans_viewer_idx on app.watch_spans (viewer_id);

-- A guest who signed in. Records of the guest from before that moment belong to the account, whenever they arrive.
create table app.watch_joins (
  guest_id   uuid primary key,
  account_id uuid not null references app.accounts (id) on delete cascade,
  joined_ms  bigint not null
);
create index watch_joins_account_idx on app.watch_joins (account_id);

-- One random salt a day. A play made while history is paused is counted under a code of that day; when the salt goes with the
-- day's raw rows, the code leads to nobody.
create table app.watch_salts (day date primary key, salt bytea not null);

-- The India day of a time in ms. India has one offset and no summer time.
create function app.india_day(p_ms bigint) returns date language sql immutable parallel safe as $$ select date '1970-01-01' + ((p_ms + 19800000) / 86400000)::integer $$;
create function app.day_code(p_viewer uuid, p_day date) returns uuid language sql volatile set search_path = '' as $$
  select coalesce((select encode(substr(sha256(salt || uuid_send(p_viewer)), 1, 16), 'hex')::uuid from app.watch_salts where day = p_day), gen_random_uuid()) $$;

-- Raw events, one partition per India day on which they arrived, dropped whole three days later. No key, no foreign key, one tiny
-- block-range index: this is the hot path. The rollup counts them on the day they happened and removes resends (same id) and
-- unknown episodes. The API has checked every value; app, net, phone and supplier come from fixed lists.
create table app.watch_events (
  day        date not null default (now() at time zone 'Asia/Kolkata')::date,
  happened   timestamptz not null,
  at         timestamptz not null default now(),                          -- when it arrived; the rollup reads by this
  id         uuid not null,                                               -- the phone's record id; a resend repeats it
  viewer_id  uuid not null,
  episode_id uuid not null,
  play       bigint not null,                                             -- the number of this play; a retry keeps it
  watched_ms integer not null check (watched_ms >= 0),                    -- real time
  played_ms  integer not null check (played_ms >= 0),                     -- time of the episode: twice as much at double speed
  from_ms    integer not null check (from_ms >= 0),
  to_ms      integer not null check (to_ms >= 0),
  start_ms   integer check (start_ms between 0 and 120000),               -- tap to first frame, on a play's first record
  stall_ms   integer not null check (stall_ms >= 0),
  quality    smallint,                                                    -- lines of the picture's narrow side
  cover      smallint,                                                    -- which cover was shown
  source     text not null check (source in ('feed', 'search', 'share', 'channel', 'next', 'list', 'alert', 'other')),
  first      text,                                                        -- the source that began this visit
  outcome    text not null check (outcome in ('playing', 'finished', 'left', 'failed')),
  share      text,                                                        -- the share link that brought the viewer
  region     text,                                                        -- the Indian state; never an address
  app        text,
  net        text,
  phone      text,                                                        -- a class, never a device
  supplier   text
) partition by range (day);
create index watch_events_at_idx on app.watch_events using brin (at) with (pages_per_range = 32, autosummarize = on);

-- What a viewer did beside playing, from the same call.
create table app.watch_signals (
  day        date not null default (now() at time zone 'Asia/Kolkata')::date,
  happened   timestamptz not null,
  at         timestamptz not null default now(),
  id         uuid not null,
  viewer_id  uuid not null,
  drama_id   uuid not null,
  episode_id uuid,
  kind       text not null check (kind in ('wall_seen', 'wall_tapped', 'tell_me', 'card_seen', 'card_tapped', 'start_intent', 'comments_opened'))
) partition by range (day);
create index watch_signals_at_idx on app.watch_signals using brin (at) with (pages_per_range = 32, autosummarize = on);

-- Cards that stood on a screen for a second: one row per call, up to 30 dramas, with the version of the list they came from.
create table app.watch_cards (
  day       date not null default (now() at time zone 'Asia/Kolkata')::date,
  happened  timestamptz not null,
  at        timestamptz not null default now(),
  id        uuid not null,
  viewer_id uuid not null,
  list      text not null,
  dramas    uuid[] not null,
  places    smallint[] not null,
  covers    smallint[] not null
) partition by range (day);
create index watch_cards_at_idx on app.watch_cards using brin (at) with (pages_per_range = 32, autosummarize = on);

-- What the rollup has counted for one viewer on the day it happened. Kept for 8 days, so that an offline play counts once however
-- late it comes. kind 'play': subject is the episode; every other kind: the drama.
create table app.watch_viewers (
  day        date not null,
  viewer_id  uuid not null,
  subject_id uuid not null,
  kind       text not null,
  key        text not null default '',                                    -- the cover, for cards shown
  n          integer not null,
  finishes   integer not null default 0,
  watched_ms integer not null default 0,
  played_ms  integer not null default 0,
  reached    integer not null default 0,                                  -- furthest point, in hundredths of the episode
  plays      bigint[] not null default '{}',                              -- the numbers of the plays counted, at most 10
  marks      text[] not null default '{}',                                -- what brought the plays of one drama: 'share:…', 'cover:…', 'region:…', 'first:…'
  seen       bigint[] not null default '{}',                              -- hashes of the records counted; a resend adds nothing
  primary key (day, viewer_id, subject_id, kind, key)
) partition by range (day);

-- A missing day never loses a record: these catch it, and watch_partition() moves the rows out.
create table app.watch_events_rest  partition of app.watch_events  default;
create table app.watch_signals_rest partition of app.watch_signals default;
create table app.watch_cards_rest   partition of app.watch_cards   default;
create table app.watch_viewers_rest partition of app.watch_viewers default;

-- Every table of this schema that is partitioned by its column "day".
create function app.day_tables() returns setof name language sql stable set search_path = '' as $$
  select c.relname from pg_catalog.pg_partitioned_table p join pg_catalog.pg_class c on c.oid = p.partrelid
    join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attnum = p.partattrs[0]
    where c.relnamespace = 'app'::regnamespace and p.partstrat = 'r' and a.attname = 'day' order by c.relname $$;

-- Attached, not created in place: writers of other days never wait. A writer of this very day that waited is told to try
-- again (23514), and the batch functions do. The tables come in the order in which the rollup and a batch reach them: this waits
-- for those, and nobody meets a deadlock.
create function app.watch_partition(p_day date) returns void language plpgsql security definer set search_path = '' as $$
declare v_table text; v_name text; v_today date := (now() at time zone 'Asia/Kolkata')::date;
begin
  if p_day not between v_today - 9 and v_today + 8 then raise exception 'day out of range' using errcode = '22023'; end if;
  insert into app.watch_salts values (p_day, uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())) on conflict (day) do nothing;
  for v_table in select t from app.day_tables() t order by array_position(array['watch_events', 'watch_viewers', 'watch_signals', 'watch_cards']::name[], t), t loop
    v_name := v_table || '_' || to_char(p_day, 'YYYYMMDD');
    continue when to_regclass('app.' || v_name) is not null;
    execute format('create table app.%I (like app.%I including all, check (day = %L))', v_name, v_table, p_day);
    execute format('lock table app.%I in access exclusive mode', v_table || '_rest');
    execute format('with moved as (delete from app.%I where day = %L returning *) insert into app.%I select * from moved', v_table || '_rest', p_day, v_name);
    execute format('alter table app.%I attach partition app.%I for values from (%L) to (%L)', v_table, v_name, p_day, p_day + 1);
    execute format('alter table app.%I enable row level security, force row level security', v_name);
    execute format('create policy closed on app.%I for select to app_worker using ((select app.worker_id()) is not null)', v_name);
  end loop;
end $$;

create table app.episode_days (
  day        date not null,
  episode_id uuid not null references app.episodes (id) on delete cascade,
  drama_id   uuid not null references app.dramas (id) on delete cascade,
  starts     bigint not null default 0,                                   -- every play, at most 10 per viewer
  views      bigint not null default 0,                                   -- viewers of that day who saw at least 3 s
  engaged    bigint not null default 0,                                   -- of these: half the episode, or 30 s
  removed    bigint not null default 0,                                   -- plays not counted: more than 10 by one viewer
  late       bigint not null default 0,                                   -- starts that arrived more than 2 days later; 7 days are waited for
  watched_ms bigint not null default 0,                                   -- real time
  played_ms  bigint not null default 0,                                   -- time of the episode
  finishes   bigint not null default 0,
  failures   bigint not null default 0,
  sources    jsonb not null default '{}'::jsonb,
  curve      integer[] not null default '{}',                             -- 100 buckets: viewers still there
  stall_ms   bigint not null default 0,
  start_hist integer[] not null default '{}',                             -- starts by time to first frame, the last number: never started. Of those that did, 95 of 100
                                                                          -- took no longer than quantile_ms(start_hist[1:210], 0.95), worked out by whoever reads it
  primary key (day, episode_id)
);
create index episode_days_drama_idx on app.episode_days (drama_id, day);
create index episode_days_episode_idx on app.episode_days (episode_id);

-- One batch from many viewers, one array per column. The API has checked every ticket and every bound. A record inside a span
-- of its viewer moves no place; inside a pause it is counted under the day's code. The place of a guest who signed in goes to the
-- account, but the raw row keeps the sender: a record sent again after the sign-in is then known again. A creator's own plays that
-- the rollup cannot see under such a name are left out here. A record older than 7 days, or one that must not count (p_counted),
-- moves the place only. An older record never moves a newer place back.
create function app.beacons(p_viewer uuid[], p_episode uuid[], p_id uuid[], p_ms bigint[], p_play bigint[], p_watched integer[], p_played integer[],
  p_from integer[], p_to integer[], p_start integer[], p_stall integer[], p_quality smallint[], p_cover smallint[], p_source text[], p_first text[],
  p_outcome text[], p_share text[], p_region text[], p_app text[], p_net text[], p_phone text[], p_supplier text[], p_counted boolean[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_counted bigint := (extract(epoch from now()) * 1000)::bigint - 604800000;
begin
  if cardinality(p_id) > 5000 then raise exception 'batch too large' using errcode = '22023'; end if;
  for i in 1..2 loop
    begin
      with x as materialized (
          select r.*, coalesce(j.account_id, r.sender) as v from unnest(p_viewer, p_episode, p_id, p_ms, p_play, p_watched, p_played, p_from, p_to, p_start,
              p_stall, p_quality, p_cover, p_source, p_first, p_outcome, p_share, p_region, p_app, p_net, p_phone, p_supplier, p_counted)
              as r(sender, e, id, ms, play, watched, played, f, t, start, stall, quality, cover, source, first, outcome, share, region, app, net, phone, supplier, counted)
            left join app.watch_joins j on j.guest_id = r.sender and r.ms <= j.joined_ms),
        m as materialized (
          select x.*, s.paused from x left join lateral (select bool_or(p.kind = 'pause') as paused from app.watch_spans p
            where p.viewer_id = x.v and x.ms >= p.from_ms and x.ms < p.until_ms and (p.episodes is null or x.e = any (p.episodes))) s on true),
        raw as (insert into app.watch_events (happened, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, start_ms, stall_ms, quality,
              cover, source, first, outcome, share, region, app, net, phone, supplier)
          select to_timestamp(ms / 1000.0), id, case when paused then app.day_code(sender, app.india_day(ms)) else sender end, e, play, watched, played,
              f, t, start, stall, quality, cover, source, first, outcome, share, region, app, net, phone, supplier
            from m where ms > v_counted and counted and not ((paused is true or v <> sender) and exists (select from app.episodes o where o.id = e and o.owner_id = v)))
      insert into app.watch_state as ws (viewer_id, episode_id, position_ms, finished, seq)
        select distinct on (v, e) v, e, t, outcome = 'finished', ms from m where paused is null and outcome <> 'failed' order by v, e, ms desc
        on conflict (viewer_id, episode_id) do update
          set position_ms = excluded.position_ms, finished = ws.finished or excluded.finished, seq = excluded.seq, seen_at = now()
          where excluded.seq > ws.seq;
      exit;
    exception when check_violation then if i = 2 then raise; end if;       -- the day got its partition while this batch waited
    end;
  end loop;
end $$;

-- The name under which a signal or a row of cards is stored: the sender, or the day's code when the sender, or the account that
-- a guest has joined since, had a pause at that time.
create function app.watch_name(p_viewer uuid, p_ms bigint) returns uuid language sql volatile set search_path = '' as $$
  select case when exists (select from app.watch_spans s where s.kind = 'pause' and p_ms >= s.from_ms and p_ms < s.until_ms
        and s.viewer_id = coalesce((select account_id from app.watch_joins where guest_id = p_viewer and p_ms <= joined_ms), p_viewer))
      then app.day_code(p_viewer, app.india_day(p_ms)) else p_viewer end $$;
create function app.signals(p_viewer uuid[], p_drama uuid[], p_episode uuid[], p_id uuid[], p_ms bigint[], p_kind text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_counted bigint := (extract(epoch from now()) * 1000)::bigint - 604800000;
begin
  if cardinality(p_id) > 5000 then raise exception 'batch too large' using errcode = '22023'; end if;
  for i in 1..2 loop
    begin
      insert into app.watch_signals (happened, id, viewer_id, drama_id, episode_id, kind)
        select to_timestamp(ms / 1000.0), id, app.watch_name(v, ms), d, e, k from unnest(p_viewer, p_drama, p_episode, p_id, p_ms, p_kind) as x(v, d, e, id, ms, k) where ms > v_counted;
      exit;
    exception when check_violation then if i = 2 then raise; end if;
    end;
  end loop;
end $$;
-- The three lists of one call are given as the text of an array.
create function app.cards(p_viewer uuid[], p_id uuid[], p_ms bigint[], p_list text[], p_dramas text[], p_places text[], p_covers text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_counted bigint := (extract(epoch from now()) * 1000)::bigint - 604800000;
begin
  if cardinality(p_id) > 5000 then raise exception 'batch too large' using errcode = '22023'; end if;
  for i in 1..2 loop
    begin
      insert into app.watch_cards (happened, id, viewer_id, list, dramas, places, covers)
        select to_timestamp(ms / 1000.0), id, app.watch_name(v, ms), l, d::uuid[], p::smallint[], c::smallint[] from unnest(p_viewer, p_id, p_ms, p_list, p_dramas, p_places, p_covers) as x(v, id, ms, l, d, p, c)
          where ms > v_counted;
      exit;
    exception when check_violation then if i = 2 then raise; end if;
    end;
  end loop;
end $$;

-- The viewer the ticket proved, bound for one transaction by the API (guest or account).
create function app.viewer_id() returns uuid language sql stable parallel safe set search_path = '' as $$
  select case when current_setting('try.viewer_id', true) ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then current_setting('try.viewer_id', true)::uuid end $$;

do $$ declare t text; begin
  foreach t in array array['watch_state', 'watch_spans', 'watch_joins', 'watch_salts', 'watch_events', 'watch_events_rest', 'watch_signals', 'watch_signals_rest',
    'watch_cards', 'watch_cards_rest', 'watch_viewers', 'watch_viewers_rest', 'episode_days'] loop
    execute format('alter table app.%I enable row level security, force row level security', t);
    execute format('create policy worker on app.%I for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null)', t);
  end loop;
  -- watch_partition() empties the default partitions for the worker.
  foreach t in array array['watch_events_rest', 'watch_signals_rest', 'watch_cards_rest', 'watch_viewers_rest', 'watch_salts'] loop
    execute format('create policy rest_move on app.%I for all to owner_migrator using (session_user = ''app_worker'') with check (session_user = ''app_worker'')', t);
  end loop;
  -- The batch functions and viewer_merge() (0025) run as the migrator, which row security also binds: only for the API's own login.
  foreach t in array array['watch_state', 'watch_spans', 'watch_joins', 'watch_events', 'watch_signals', 'watch_cards'] loop
    execute format('create policy api_batch on app.%I for all to owner_migrator using (session_user = ''app_user'') with check (session_user = ''app_user'')', t);
  end loop;
end $$;
create policy api_batch  on app.watch_salts  for select to owner_migrator using (session_user = 'app_user');
create policy api_batch  on app.episodes     for select to owner_migrator using (session_user = 'app_user');
create policy own        on app.watch_state  for all to app_user using (viewer_id = (select app.viewer_id())) with check (viewer_id = (select app.viewer_id()));
create policy own        on app.watch_spans  for all to app_user using (viewer_id = (select app.viewer_id())) with check (viewer_id = (select app.viewer_id()));
create policy own        on app.watch_joins  for select to app_user using (guest_id = (select app.viewer_id()));
create policy days_owner on app.episode_days for select to app_user using (exists (select from app.dramas d where d.id = drama_id and d.owner_id = (select app.me())));

revoke all on function app.beacons(uuid[], uuid[], uuid[], bigint[], bigint[], integer[], integer[], integer[], integer[], integer[], integer[], smallint[], smallint[],
  text[], text[], text[], text[], text[], text[], text[], text[], text[], boolean[]), app.signals(uuid[], uuid[], uuid[], uuid[], bigint[], text[]),
  app.cards(uuid[], uuid[], bigint[], text[], text[], text[], text[]), app.watch_partition(date), app.day_tables(), app.viewer_id(), app.india_day(bigint),
  app.day_code(uuid, date), app.watch_name(uuid, bigint) from public;
grant execute on function app.beacons(uuid[], uuid[], uuid[], bigint[], bigint[], integer[], integer[], integer[], integer[], integer[], integer[], smallint[], smallint[],
  text[], text[], text[], text[], text[], text[], text[], text[], text[], boolean[]), app.signals(uuid[], uuid[], uuid[], uuid[], bigint[], text[]),
  app.cards(uuid[], uuid[], bigint[], text[], text[], text[], text[]), app.viewer_id() to app_user;
grant execute on function app.watch_partition(date) to app_worker;
grant select, delete on app.watch_state to app_user;
grant select, insert, delete, update (until_ms) on app.watch_spans to app_user;
grant select (guest_id) on app.watch_joins to app_user;
grant select on app.episode_days to app_user;
grant select, delete on app.watch_state, app.watch_spans, app.watch_joins to app_worker;
grant select, insert, update, delete on app.episode_days to app_worker;
grant select, insert, update on app.watch_viewers to app_worker;
grant select on app.watch_events, app.watch_signals, app.watch_cards, app.watch_events_rest, app.watch_signals_rest, app.watch_cards_rest, app.watch_viewers_rest to app_worker;
