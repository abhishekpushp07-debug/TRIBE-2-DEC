-- VD-913 · The live page: can people watch right now? The worker measures, these tables keep what it found, and two functions read
-- them for staff and for the watcher outside. No table here knows a viewer, and a group of fewer than ten people is never written
-- under its own name.

-- The newest reading of each figure in each minute, and the moment at which it was true. What could not be measured has no row, so
-- the last one grows old and the page says unknown. A null value: measured, and there was nothing to count.
create table app.live_figures (
  figure text        not null check (figure ~ '^[a-z][a-z0-9_]{2,19}$'),
  minute timestamptz not null,
  value  numeric,
  basis  bigint,                                                          -- of how many plays, starts, seconds, calls or jobs
  at     timestamptz not null,
  primary key (figure, minute)
);

-- What each API process counted in its last ten seconds: calls, those that ended in an error of ours, and the watch records in them.
-- Kept for two hours. Without these lines nobody can tell an empty night from records that do not arrive.
create table app.live_calls (
  slot    timestamptz not null default now(),
  process uuid        not null,
  calls   integer     not null check (calls >= 0),
  errors  integer     not null check (errors between 0 and calls),
  records integer     not null check (records >= 0),
  primary key (slot, process)
);

-- One minute, split by each way, and split again inside one value of another way ("net:4g"). Fewer than ten people stand under
-- "other". By minute for 14 days, the inner splits for two hours.
create table app.live_splits (
  minute     timestamptz not null,
  inside     text        not null default '',
  way        text        not null check (way in ('all', 'app', 'net', 'carrier', 'region', 'supplier', 'phone', 'drama')),
  value      text        not null,
  people     integer     not null,
  tries      integer     not null,
  failed     integer     not null,
  starts     integer     not null,
  slow       integer     not null,                                        -- starts of more than two seconds
  watched_ms bigint      not null,
  stall_ms   bigint      not null,
  primary key (minute, inside, way, value)
);
-- A year by day: the most people of any minute, and the sums.
create table app.live_days (
  day        date    not null,
  way        text    not null,
  value      text    not null,
  people     integer not null,
  tries      bigint  not null,
  failed     bigint  not null,
  starts     bigint  not null,
  slow       bigint  not null,
  watched_ms bigint  not null,
  stall_ms   bigint  not null,
  primary key (day, way, value)
);

-- What today has cost so far, one line for each meter. `at`: the moment up to which that meter has counted.
create table app.spend_days (
  day         date        not null,
  item        text        not null check (item ~ '^[a-z][a-z_]{1,29}$'),
  spent_paise bigint      not null check (spent_paise >= 0),
  currency    text        not null default 'INR' check (currency = 'INR'),
  at          timestamptz not null default now(),
  primary key (day, item)
);

-- Releases, setting changes, alerts and big episodes on the time line. `key` keeps one event from standing there twice.
create table app.live_marks (
  id   uuid        primary key default uuidv7(),
  key  text        not null unique default gen_random_uuid()::text,
  at   timestamptz not null default now(),
  kind text        not null check (kind in ('release', 'setting', 'alert', 'episode')),
  what text        not null check (char_length(what) between 1 and 200),
  who  text        not null check (char_length(who) between 1 and 80)
);
create index live_marks_at_idx on app.live_marks (at);
-- A guest who signed in a moment ago is one person: the count of viewers reads only the newest of these rows.
create index watch_joins_recent_idx on app.watch_joins (joined_ms);

-- What the database already writes down becomes a mark in the same commit. It never raises: a mark is worth less than the act.
create function app.mark_live() returns trigger language plpgsql security definer set search_path = '' as $$
declare r jsonb := to_jsonb(new); v_kind text := 'setting'; v_what text; v_who text; v_key text := r ->> 'id';
begin
  case tg_argv[0]
    when 'staff' then
      select r ->> 'act', m.name into v_what, v_who from app.staff_members m where m.account_id = (r ->> 'staff_id')::uuid;
    when 'operator' then v_what := r ->> 'action'; v_who := r ->> 'actor_ref';
    when 'alert' then v_kind := 'alert'; v_what := 'case ' || (r ->> 'kind'); v_who := 'worker'; v_key := concat_ws(':', r ->> 'case_id', r ->> 'kind', r ->> 'n');
    when 'episode' then
      select 'episode', d.title || ' · ' || (r ->> 'number'), c.name into v_kind, v_what, v_who
        from app.dramas d join app.channels c on c.id = d.channel_id join app.target_counts f on f.target_id = c.id and f.metric = 'follows'
        where d.id = (r ->> 'drama_id')::uuid and f.n >= 10000;           -- a channel whose release moves the whole crowd
  end case;
  insert into app.live_marks (key, kind, what, who) select tg_argv[0] || ':' || v_key, v_kind, left(v_what, 200), left(coalesce(v_who, 'unknown'), 80)
    where v_what is not null on conflict (key) do nothing;
  return null;
end $$;
create trigger mark_live after insert on app.staff_log for each row
  when (new.act in ('rules.publish', 'legal_hold.set', 'legal_hold.end') and not new.refused) execute function app.mark_live('staff');
create trigger mark_live after insert on app.audit_log for each row when (new.actor_kind = 'operator') execute function app.mark_live('operator');
create trigger mark_live after insert on app.case_alerts for each row execute function app.mark_live('alert');
create trigger mark_live after update of state on app.episodes for each row
  when (new.state = 'published' and old.state <> 'published') execute function app.mark_live('episode');

create function app.live_report(p_process uuid, p_calls integer, p_errors integer, p_records integer) returns void language sql security definer set search_path = '' as $$
  insert into app.live_calls (process, calls, errors, records) values (p_process, p_calls, p_errors, p_records) $$;

-- An opening is written down before anything is shown, and everything shown asks for the opening of this very session.
create function app.open_live() returns void language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_role('senior', 'admin') then raise exception 'not allowed' using errcode = 'TS003'; end if;
  perform app.log_act('live.open', null, app.staff_session(), 'opened');
end $$;
create function app.sees_live() returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if session_user = 'app_worker' and app.worker_id() is not null then return; end if;
  if not app.has_role('senior', 'admin') then raise exception 'not allowed' using errcode = 'TS003'; end if;
  if not exists (select from app.staff_log l where l.subject = app.staff_session() and l.staff_id = app.me() and l.act = 'live.open') then
    raise exception 'open the page first' using errcode = 'TS004'; end if;
end $$;

-- The whole page in one answer. In a line of hours each point is the worst minute of its hour, so nothing bad is averaged away.
create function app.live_picture(p_range text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_step interval := case p_range when 'hour' then '1 minute' else '1 hour' end;
  v_span interval := case p_range when 'hour' then '1 hour' when 'fortnight' then '14 days' else '366 days' end;
begin
  perform app.sees_live();
  if p_range not in ('hour', 'fortnight', 'year') then raise exception 'no such range' using errcode = 'TS011'; end if;
  return jsonb_build_object('now', now(), 'range', p_range,
    'figures', (select jsonb_agg(jsonb_build_object('figure', f.figure, 'value', round(n.value, 3), 'basis', n.basis, 'at', n.at) order by f.place)
      from unnest(array['viewers', 'success', 'start_p50', 'start_p95', 'stalls', 'errors', 'queue', 'orders', 'room', 'money']) with ordinality f (figure, place)
        left join lateral (select x.value, x.basis, x.at from app.live_figures x where x.figure = f.figure order by x.minute desc limit 1) n on true),
    'line', case when p_range = 'year' then
        (select coalesce(jsonb_agg(jsonb_build_object('at', d.day, 'viewers', d.people, 'success', round(100.0 * (d.tries - d.failed) / nullif(d.tries, 0), 2),
            'stalls', round(100.0 * d.stall_ms / nullif(d.watched_ms + d.stall_ms, 0), 2)) order by d.day), '[]') from app.live_days d where d.way = 'all' and d.day > (now() - v_span)::date)
      else
        (select coalesce(jsonb_agg(p.point order by p.at), '[]') from (
          select b.at, jsonb_build_object('at', b.at) || jsonb_object_agg(b.figure, round(b.value, 2)) as point from (
            select date_bin(v_step, x.minute, 'epoch') as at, x.figure, case when x.figure = 'success' then min(x.value) else max(x.value) end as value from app.live_figures x
              where x.figure in ('viewers', 'success', 'start_p95', 'stalls', 'errors') and x.minute > now() - v_span group by 1, 2) b group by b.at) p) end,
    'marks', (select coalesce(jsonb_agg(jsonb_build_object('at', m.at, 'kind', m.kind, 'what', m.what, 'who', m.who) order by m.at), '[]')
      from (select x.at, x.kind, x.what, x.who from app.live_marks x where x.at > now() - v_span order by x.at desc limit 500) m));
end $$;

-- The last five closed minutes together, split by every way inside `p_inside`: '' for everybody, or one value of one way.
create function app.live_split(p_inside text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_last timestamptz := (select max(s.minute) from app.live_splits s where s.minute > now() - interval '1 hour');
begin
  perform app.sees_live();
  return jsonb_build_object('minute', v_last, 'inside', p_inside, 'rows', (
    select coalesce(jsonb_agg(jsonb_build_object('way', r.way, 'value', r.value, 'title', d.title, 'people', r.people, 'tries', r.tries, 'failed', r.failed,
        'starts', r.starts, 'slow', r.slow, 'watched_ms', r.watched_ms, 'stall_ms', r.stall_ms) order by r.way, r.people desc, r.value), '[]')
      from (select s.way, s.value, max(s.people) as people, sum(s.tries) as tries, sum(s.failed) as failed, sum(s.starts) as starts, sum(s.slow) as slow,
          sum(s.watched_ms) as watched_ms, sum(s.stall_ms) as stall_ms from app.live_splits s
          where s.minute > v_last - interval '5 minutes' and s.minute <= v_last and s.inside = p_inside group by s.way, s.value) r
        left join app.dramas d on d.id = case when r.way = 'drama' and r.value ~ '^[0-9a-f-]{36}$' then r.value::uuid end));
end $$;

do $$ declare t text; begin
  foreach t in array array['live_figures', 'live_calls', 'live_splits', 'live_days', 'live_marks', 'spend_days'] loop
    execute format('alter table app.%I enable row level security, force row level security', t);
    execute format('create policy %I on app.%I for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()))', t || '_program', t);
    execute format('create policy %I on app.%I for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null)', t || '_worker', t);
    execute format('grant select, insert, update, delete on app.%I to app_worker', t);
  end loop;
end $$;
-- The release round runs as the worker: it reads how many follow a channel, to tell a big episode from the others.
create policy counts_mark on app.target_counts for select to owner_migrator using (session_user = 'app_worker' and metric = 'follows');

revoke all on function app.mark_live(), app.live_report(uuid, integer, integer, integer), app.open_live(), app.sees_live(), app.live_picture(text), app.live_split(text) from public;
grant execute on function app.live_report(uuid, integer, integer, integer), app.open_live(), app.live_picture(text), app.live_split(text) to app_user;
grant execute on function app.live_picture(text) to app_worker;
