-- VD-711 · The comparison of uploads at the size of a hundred thousand episodes: an index of the words of a print, the sound
-- beside the picture, whom an owner allows, and the run that prints older files.
alter table app.fingerprints
  add column version smallint not null default 1,                          -- which way of printing; two ways are never compared
  add column compared_at timestamptz;                                      -- set in the transaction that wrote what was found
drop function app.print_candidates(uuid, integer[]), app.save_print(uuid, text, integer, bytea, integer[]);
drop table app.print_bands;

-- What the index knows of a print: every four bytes of the pictures, and of the sound the first four of each second. An empty
-- picture and a quiet second are zero, and nobody is found by them. Its cost is told, so no plan ever asks it of every print.
create function app.print_keys(p_hashes bytea, p_sound bytea) returns integer[] language sql immutable parallel safe cost 10000 set search_path = '' as $$
  select coalesce(array_agg(w.k), '{}') from (
    select ('x' || encode(substring(p_hashes from 4 * i + 1 for 4), 'hex'))::bit(32)::integer as k from generate_series(0, length(p_hashes) / 4 - 1) i
    union all select ('x' || encode(substring(p_sound from 16 * i + 1 for 4), 'hex'))::bit(32)::integer from generate_series(0, length(p_sound) / 16 - 1) i) w
  where w.k <> 0 $$;
create index fingerprints_keys_idx on app.fingerprints using gin (app.print_keys(hashes, sound)) with (fastupdate = off);
-- Row security refuses an index to every operator that is not marked leakproof. Who logged in is settled while the query is
-- planned (app.asked_by_worker, immutable), so this policy costs the index nothing.
create policy fingerprints_index on app.fingerprints for select to owner_migrator using (app.asked_by_worker());

-- Whom the owner of a work allows to use it. An end is written, never a deletion: what went out under it stays (VD-711.10).
create table app.work_permits (
  id         uuid primary key default uuidv7(),
  drama_id   uuid not null references app.dramas (id) on delete cascade,
  owner_id   uuid not null references app.accounts (id),
  channel_id uuid not null references app.channels (id) on delete cascade,
  created_at timestamptz not null default now(),
  ended_at   timestamptz
);
create unique index work_permits_one_idx on app.work_permits (drama_id, channel_id) where ended_at is null;
create index work_permits_drama_idx on app.work_permits (drama_id);
create index work_permits_owner_idx on app.work_permits (owner_id);
create index work_permits_channel_idx on app.work_permits (channel_id);
-- A drama that is only there to be compared with (VD-711.14): its owner releases elsewhere, and it never goes out here.
create table app.work_references (
  drama_id   uuid primary key references app.dramas (id) on delete cascade,
  owner_id   uuid not null references app.accounts (id),
  created_at timestamptz not null default now()
);
create index work_references_owner_idx on app.work_references (owner_id);
create function app.guard_reference() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select from app.work_references r where r.drama_id = new.id) then return new; end if;
  if session_user = 'app_user' then raise exception 'a reference is never released' using errcode = 'TS004'; end if;
  return null;                                                             -- the worker's release round passes over this one
end $$;
create trigger guard_reference before update of state on app.dramas for each row
  when (session_user in ('app_user', 'app_worker') and old.state <> new.state and new.state in ('scheduled', 'published')) execute function app.guard_reference();

-- Pictures of two files that are alike. Without a restriction the owner of the work had allowed it.
alter table app.print_matches alter column restriction_id drop not null;

-- A sound that more than one file holds, and where each holds it.
create table app.sounds (id uuid primary key default uuidv7(), created_at timestamptz not null default now());
create table app.sound_uses (
  sound_id   uuid not null references app.sounds (id) on delete cascade,
  media_id   uuid not null references app.media_assets (id) on delete cascade,
  at_second  integer not null check (at_second >= 0),
  seconds    integer not null check (seconds > 0),
  case_id    uuid references app.cases (id),                               -- set: a person looks at the answers of this file and another
  created_at timestamptz not null default now(),
  primary key (sound_id, media_id)
);
create index sound_uses_media_idx on app.sound_uses (media_id);
create index sound_uses_case_idx on app.sound_uses (case_id);

-- The run over older files: one for each way of printing, over every live file in the order of their arrival.
create table app.print_runs (
  version smallint primary key,
  after   uuid not null default '00000000-0000-0000-0000-000000000000',    -- every file up to this one was looked at
  over_at timestamptz
);
create table app.print_tasks (
  media_id     uuid primary key references app.media_assets (id) on delete cascade,
  leased_until timestamptz not null,
  tries        smallint not null default 1
);

-- One at a time: of two copies on their way at once, the later one sees the first. A new way of printing takes the place of the
-- old one and leaves who came first.
create function app.save_print(p_media uuid, p_sha text, p_version integer, p_seconds integer, p_hashes bytea, p_sound bytea) returns bigint
language plpgsql security definer set search_path = '' as $$
declare v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtextextended('app.fingerprints', 0));
  insert into app.fingerprints as f (media_id, sha256, version, seconds, hashes, sound) values (p_media, p_sha, p_version, p_seconds, p_hashes, p_sound)
    on conflict (media_id) do update set version = excluded.version, seconds = excluded.seconds, hashes = excluded.hashes, sound = excluded.sound
      where f.version < excluded.version or f.sound is null returning f.seq into v_id;
  delete from app.print_tasks t where t.media_id = p_media;
  return v_id;
end $$;
-- Is this file a copy of an earlier one: held for it, or allowed by the owner of the work?
create function app.is_copy(p_media uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.print_matches x where x.media_id = p_media
    and (x.restriction_id is null or not exists (select from app.restriction_lifts l where l.restriction_id = x.restriction_id))) $$;
-- Which stored prints hold the words of a new one. Worth a look are earlier uploads of other accounts that are no copies
-- themselves, and every removed video, except for the owner whose claim removed it. A word that
-- more than 64 prints hold is a common one: the first of them say so. key null: the very same file.
create function app.print_near(p_media uuid, p_version integer, p_keys integer[]) returns table (key integer, seq bigint, owner_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare me record;
begin
  select f.seq, f.sha256, m.owner_id into me from app.fingerprints f join app.media_assets m on m.id = f.media_id where f.media_id = p_media;
  return query with hit as materialized (
      select k as key, x.seq from unnest(p_keys) k cross join lateral (select f.seq from app.fingerprints f
        where app.print_keys(f.hashes, f.sound) @> array[k] and f.version = p_version limit 64) x
      union all select null, f.seq from app.fingerprints f where f.sha256 = me.sha256),
    rival as (select f.seq, f.owner_id from (select distinct hit.seq from hit) h cross join lateral
        (select f.seq, f.media_id, f.case_id, m.owner_id from app.fingerprints f left join app.media_assets m on m.id = f.media_id where f.seq = h.seq limit 1) f
      where f.seq <> me.seq and case when f.case_id is null
        then f.seq < me.seq and f.owner_id <> me.owner_id and not app.is_copy(f.media_id)
        else not exists (select from app.claim_targets t join app.claims c on c.id = t.claim_id where t.case_id = f.case_id and t.state = 'removed' and c.reporter_id = me.owner_id) end)
    select hit.key, hit.seq, rival.owner_id from hit join rival on rival.seq = hit.seq;
end $$;
-- Did the owner of this earlier file allow the uploader's channel to use the work?
create function app.permitted(p_media uuid, p_other bigint) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.fingerprints f join app.media_assets o on o.id = f.media_id join app.work_permits p on p.drama_id = o.drama_id and p.ended_at is null
    join app.channels c on c.id = p.channel_id join app.media_assets m on m.owner_id = c.owner_id where f.seq = p_other and f.case_id is null and m.id = p_media) $$;
-- p_match: at, otherAt, seconds, change. Allowed: it is written down and holds nobody. Else the episode waits for a person.
create function app.take_match(p_media uuid, p_other bigint, p_match jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not app.permitted(p_media, p_other) then return app.hold_match(p_media, p_other, p_match); end if;
  insert into app.print_matches (media_id, other_id, owner_id, at_second, other_second, seconds, change, blocked)
    select m.id, p_other, m.owner_id, (p_match ->> 'at')::integer, (p_match ->> 'otherAt')::integer, (p_match ->> 'seconds')::integer, p_match ->> 'change', false
      from app.media_assets m where m.id = p_media on conflict do nothing;
  return null;
end $$;
-- The same sound in two files. Where the earlier one has a known sound at that place, it is the same one.
create function app.take_sound(p_media uuid, p_other bigint, p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_other uuid := (select f.media_id from app.fingerprints f where f.seq = p_other); v_sound uuid; v_at integer := (p ->> 'otherAt')::integer; v_seconds integer := (p ->> 'seconds')::integer;
begin
  if v_other is null then return null; end if;                             -- the file is gone, its print alone stays
  select u.sound_id into v_sound from app.sound_uses u where u.media_id = v_other and u.at_second < v_at + v_seconds and v_at < u.at_second + u.seconds
    order by least(u.at_second + u.seconds, v_at + v_seconds) - greatest(u.at_second, v_at) desc, u.created_at limit 1;
  if v_sound is null then
    insert into app.sounds default values returning id into v_sound;
    insert into app.sound_uses (sound_id, media_id, at_second, seconds) values (v_sound, v_other, v_at, v_seconds);
  end if;
  insert into app.sound_uses (sound_id, media_id, at_second, seconds) values (v_sound, p_media, (p ->> 'at')::integer, v_seconds) on conflict do nothing;
  return v_sound;
end $$;
create function app.end_match(p_media uuid) returns void language sql security definer set search_path = '' as $$
  update app.fingerprints f set compared_at = now() where f.media_id = p_media $$;

-- The next live file without a print of this kind, for one worker, for as long as its lease. A file whose worker died goes first.
create function app.print_next(p_version integer, p_lease interval) returns table (media_id uuid, drama_id uuid, sha256 text, package text, silent boolean)
language plpgsql security definer set search_path = '' as $$
declare v uuid; v_run app.print_runs;
begin
  update app.print_tasks t set leased_until = now() + p_lease, tries = t.tries + 1 where t.media_id = (select x.media_id from app.print_tasks x
    where x.leased_until <= now() and x.tries < 5 order by x.leased_until limit 1 for update skip locked) returning t.media_id into v;
  if v is null then
    insert into app.print_runs (version) values (p_version) on conflict do nothing;
    select * into v_run from app.print_runs r where r.version = p_version for update;
    if v_run.over_at is not null then return; end if;
    select m.id into v from app.media_assets m where m.id > v_run.after and m.state = 'ready' and m.kind <> 'cover' and m.package is not null
      and (exists (select from app.episodes e where e.media_id = m.id) or exists (select from app.dramas d where d.trailer_id = m.id))
      and not exists (select from app.fingerprints f where f.media_id = m.id and f.version >= p_version and f.sound is not null) order by m.id limit 1;
    update app.print_runs r set after = coalesce(v, r.after), over_at = case when v is null then now() end where r.version = p_version;
    if v is null then return; end if;
    insert into app.print_tasks (media_id, leased_until) values (v, now() + p_lease);
  end if;
  return query select m.id, m.drama_id, m.sha256, m.package, coalesce((m.manifest ->> 'silent')::boolean, false) from app.media_assets m where m.id = v;
end $$;

do $$ declare t text; begin
  foreach t in array array['work_permits', 'work_references', 'sounds', 'sound_uses', 'print_runs', 'print_tasks'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format('create policy %I on app.%I for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()))',
      t || case when t like 'work_%' then '_erase' else '_program' end, t);
    execute format('create policy %I on app.%I for select to app_worker using ((select app.worker_id()) is not null)', t || '_worker', t);
    execute format('grant select on app.%I to app_worker', t);
  end loop;
end $$;
-- The owner of the drama alone writes them, and only for a drama that is theirs.
create policy permits_owner on app.work_permits for all to app_user using (owner_id = (select app.me()))
  with check (owner_id = (select app.me()) and exists (select from app.dramas d where d.id = drama_id and d.owner_id = (select app.me())));
grant select, insert (drama_id, owner_id, channel_id), update (ended_at) on app.work_permits to app_user;
create policy references_owner on app.work_references for all to app_user using (owner_id = (select app.me()))
  with check (owner_id = (select app.me()) and exists (select from app.dramas d where d.id = drama_id and d.owner_id = (select app.me()) and d.published_at is null and d.state = 'draft'));
grant select, insert (drama_id, owner_id), delete on app.work_references to app_user;
revoke all on function app.print_keys(bytea, bytea), app.guard_reference(), app.is_copy(uuid), app.permitted(uuid, bigint), app.save_print(uuid, text, integer, integer, bytea, bytea),
  app.print_near(uuid, integer, integer[]), app.take_match(uuid, bigint, jsonb), app.take_sound(uuid, bigint, jsonb), app.end_match(uuid), app.print_next(integer, interval) from public;
grant execute on function app.save_print(uuid, text, integer, integer, bytea, bytea), app.print_near(uuid, integer, integer[]), app.take_match(uuid, bigint, jsonb),
  app.take_sound(uuid, bigint, jsonb), app.end_match(uuid), app.print_next(integer, interval) to app_worker;

alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, sets, why, label, takes) values
  ('work_permits', 'owner_id = $1', 0, null, 'whom the owner of a work allowed', 'Channels allowed to use my works / मेरी रचनाओं की अनुमति', 'drama_id, channel_id, created_at, ended_at'),
  ('work_references', 'owner_id = $1', 0, null, 'dramas kept only for comparison', 'Works kept for comparison / मिलान के लिए रखी रचनाएँ', 'drama_id, created_at');
alter table app.data_map force row level security;
