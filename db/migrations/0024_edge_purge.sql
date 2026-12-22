-- VD-307 · Taking a video back. A signed address outlives a hide, so whatever leaves the public state gets a new unguessable
-- folder in the same transaction; the worker moves the files there, deletes the old folder and empties the edge.
-- Triggers do it, so no code path and no hand-written update can forget it.
-- What the edge refuses although its signature is good, one line each: a drama, a package, one pass by its number, or the shared
-- free address of one package. The worker writes the lines to a file the edge reads; a line ends by itself at "until".
create table app.edge_blocks (
  kind  text not null check (kind in ('drama', 'package', 'pass', 'free')),
  name  text not null,
  until timestamptz not null,
  primary key (kind, name)
);
create function app.edge_blocks_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from changed) then insert into app.outbox_events (topic, op_key) values ('edge.block', 'edge.block:' || gen_random_uuid()); end if;
  return null;
end $$;
create trigger edge_blocks_added   after insert on app.edge_blocks referencing new table as changed for each statement execute function app.edge_blocks_changed();
create trigger edge_blocks_moved   after update on app.edge_blocks referencing new table as changed for each statement execute function app.edge_blocks_changed();
create trigger edge_blocks_removed after delete on app.edge_blocks referencing old table as changed for each statement execute function app.edge_blocks_changed();

-- No address lives longer than 7 days, so no line has to live longer than 8.
create function app.edge_purge(p_drama uuid, p_moves jsonb) returns void language sql set search_path = '' as $$
  insert into app.edge_blocks select 'package', key, now() + interval '8 days' from jsonb_object_keys(p_moves) as key on conflict (kind, name) do nothing;
  insert into app.outbox_events (topic, op_key, subject_id, payload) values ('edge.purge', 'edge.purge:' || gen_random_uuid(), p_drama, jsonb_build_object('moves', p_moves));
$$;
create function app.reseal(p_drama uuid, p_asset uuid) returns void language plpgsql set search_path = '' as $$
declare v_moves jsonb;
begin
  with old as (select id, package from app.media_assets where drama_id = p_drama and package is not null and (p_asset is null or id = p_asset) order by id for update),
    new as (update app.media_assets m set package = replace(gen_random_uuid()::text, '-', '') from old where m.id = old.id returning m.id, m.package)
  select jsonb_object_agg(old.package, new.package) into v_moves from old join new using (id);
  if v_moves is not null then perform app.edge_purge(p_drama, v_moves); end if;
end $$;

-- Episodes that left the public state a short while ago. A phone that still plays one learns it from the answer to its next watch
-- record, also when the whole episode is already loaded (VD-704).
create table app.episodes_gone (episode_id uuid primary key references app.episodes (id) on delete cascade, at timestamptz not null default now());
create index episodes_gone_at_idx on app.episodes_gone (at);

create function app.episode_left() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- In a drama that is off show already the files have moved: its creator may hide or change episodes there without moving them again.
  if new.state in ('published', 'hidden') and not new.held
    and not exists (select from app.dramas where id = old.drama_id and state = 'published' and not held) then return null; end if;
  insert into app.episodes_gone values (old.id, now()) on conflict (episode_id) do update set at = excluded.at;
  perform app.reseal(old.drama_id, old.media_id);
  return null;
end $$;
create trigger episode_left after update of state, held, media_id on app.episodes for each row
  when (old.state = 'published' and not old.held and old.media_id is not null and (new.state <> 'published' or new.held or new.media_id is distinct from old.media_id))
  execute function app.episode_left();

create function app.drama_left() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.state <> 'published' or new.held then
    insert into app.episodes_gone select id, now() from app.episodes where drama_id = old.id and state = 'published' on conflict (episode_id) do update set at = excluded.at;
    perform app.reseal(old.id, null);
    return null;
  end if;
  if new.cover_id is distinct from old.cover_id and old.cover_id is not null then perform app.reseal(old.id, old.cover_id); end if;
  if new.trailer_id is distinct from old.trailer_id and old.trailer_id is not null then perform app.reseal(old.id, old.trailer_id); end if;
  return null;
end $$;
create trigger drama_left after update of state, held, cover_id, trailer_id on app.dramas for each row
  when (old.state = 'published' and not old.held) execute function app.drama_left();

-- The file itself: a later verdict takes ready away, or the pipeline puts a new package in place of the old one.
create function app.asset_left() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.package is not distinct from old.package then perform app.reseal(old.drama_id, old.id); return null; end if;
  perform app.edge_purge(old.drama_id, jsonb_build_object(old.package, null));
  return null;
end $$;
create trigger asset_left after update of state, package on app.media_assets for each row
  when (pg_trigger_depth() = 0 and old.state = 'ready' and old.package is not null and (new.state <> 'ready' or new.package is distinct from old.package))
  execute function app.asset_left();

-- A shared free address lives up to 72 hours. When the drama takes the episode behind the lock, or becomes UA16, the address of
-- its package goes on the list; passes for the same files play on. It comes off when the episode is free for all again.
create function app.free_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  with p as (select m.package, e.number <= new.free_episodes and new.rating is distinct from 'UA16' as open
      from app.episodes e join app.media_assets m on m.id = e.media_id
      where e.drama_id = new.id and m.package is not null and e.number <= greatest(old.free_episodes, new.free_episodes)),
    back as (delete from app.edge_blocks b using p where b.kind = 'free' and b.name = p.package and p.open)
  insert into app.edge_blocks select 'free', package, now() + interval '72 hours' from p where not open on conflict (kind, name) do update set until = excluded.until;
  return null;
end $$;
create trigger free_changed after update of free_episodes, rating on app.dramas for each row
  when (old.published_at is not null and (old.free_episodes <> new.free_episodes or (old.rating = 'UA16') is distinct from (new.rating = 'UA16')))
  execute function app.free_changed();

-- Every pass given, by its own number, so that one can be named at the edge. One partition per India day on which passes end.
create table app.passes (
  day        date not null,
  number     text not null check (number ~ '^[0-9a-f]{16}$'),
  viewer_id  uuid not null,                                               -- an account or a guest
  drama_id   uuid not null,
  session_id uuid,
  ends_at    timestamptz not null
) partition by range (day);
create index passes_viewer_idx on app.passes (viewer_id);
create table app.passes_rest partition of app.passes default;

-- Staff cut one viewer off one drama, or off everything (drama_id null). A row is never changed, only its end is moved.
create table app.pass_blocks (
  id         uuid primary key default uuidv7(),
  viewer_id  uuid not null,
  drama_id   uuid references app.dramas (id),
  case_ref   text not null check (length(case_ref) between 1 and 64),
  reason     text not null check (reason ~ '^[A-Z][A-Z_]{1,40}$'),
  actor_id   uuid,                                                        -- who cut
  until      timestamptz not null default 'infinity',
  created_at timestamptz not null default now()
);
create index pass_blocks_viewer_idx on app.pass_blocks (viewer_id);
create index pass_blocks_drama_idx on app.pass_blocks (drama_id);

-- The API gives a blocked viewer nothing new; the passes already out go on the list here, and come off when the block ends. The
-- lock is the one the API takes before it looks for a block, so a pass given in this very moment is on the list or is not given.
-- It is one of 1,024, so that a block of many viewers at once cannot fill the lock table.
create function app.pass_lock(p_viewer uuid) returns integer language sql immutable set search_path = '' as $$ select uuid_hash(p_viewer) & 1023 $$;
create function app.pass_blocked() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(24, app.pass_lock(new.viewer_id));
  if new.until > now() then
    insert into app.edge_blocks select 'pass', number, least(ends_at, new.until) from app.passes
      where viewer_id = new.viewer_id and (new.drama_id is null or drama_id = new.drama_id) and ends_at > now() on conflict (kind, name) do nothing;
  else
    delete from app.edge_blocks where kind = 'pass' and name in (select number from app.passes p where p.viewer_id = new.viewer_id and p.ends_at > now()
      and not exists (select from app.pass_blocks b where b.viewer_id = p.viewer_id and b.until > now() and (b.drama_id is null or b.drama_id = p.drama_id)));
  end if;
  return null;
end $$;
create trigger pass_blocked after insert or update of until on app.pass_blocks for each row execute function app.pass_blocked();

-- A phone that was signed out loses its running passes too.
create function app.session_passes_end() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app.edge_blocks select 'pass', number, ends_at from app.passes
    where viewer_id = new.account_id and session_id = new.id and ends_at > now() on conflict (kind, name) do nothing;
  return null;
end $$;
create trigger session_passes_end after update of revoked_at on app.sessions for each row
  when (old.revoked_at is null and new.revoked_at is not null) execute function app.session_passes_end();

alter table app.episodes_gone enable row level security; alter table app.episodes_gone force row level security;
alter table app.edge_blocks enable row level security; alter table app.edge_blocks force row level security;
alter table app.pass_blocks enable row level security; alter table app.pass_blocks force row level security;
alter table app.passes      enable row level security; alter table app.passes      force row level security;
alter table app.passes_rest enable row level security; alter table app.passes_rest force row level security;
create policy blocks_own    on app.pass_blocks for select to app_user using (viewer_id in ((select app.me()), (select app.viewer_id())));
create policy blocks_worker on app.pass_blocks for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy lines_worker  on app.edge_blocks for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy gone_lately   on app.episodes_gone for select to app_user using (at > now() - interval '6 hours');
create policy gone_worker   on app.episodes_gone for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy passes_own    on app.passes for insert to app_user with check (viewer_id in ((select app.me()), (select app.viewer_id())));
create policy passes_worker on app.passes for select to app_worker using ((select app.worker_id()) is not null);
create policy rest_worker   on app.passes_rest for select to app_worker using ((select app.worker_id()) is not null);
create policy rest_move     on app.passes_rest for all to owner_migrator using (session_user = 'app_worker') with check (session_user = 'app_worker');
grant select on app.pass_blocks, app.episodes_gone to app_user;
grant insert on app.passes to app_user;
grant select, insert, update (until) on app.pass_blocks to app_worker;
grant select, insert, update, delete on app.edge_blocks to app_worker;
grant select on app.passes, app.passes_rest to app_worker;
grant select, delete on app.episodes_gone to app_worker;

-- The trigger functions run as the migrator, which row security also binds: these rows open only from inside a trigger.
create policy media_reseal     on app.media_assets for all to owner_migrator using (pg_trigger_depth() > 0) with check (pg_trigger_depth() > 0);
create policy episodes_trigger on app.episodes     for select to owner_migrator using (pg_trigger_depth() > 0);
create policy dramas_trigger   on app.dramas       for select to owner_migrator using (pg_trigger_depth() > 0);
create policy gone_trigger     on app.episodes_gone for all to owner_migrator using (pg_trigger_depth() > 0) with check (pg_trigger_depth() > 0);
create policy lines_trigger    on app.edge_blocks  for all to owner_migrator using (pg_trigger_depth() > 0) with check (pg_trigger_depth() > 0);
create policy passes_trigger   on app.passes       for select to owner_migrator using (pg_trigger_depth() > 0);
create policy blocks_trigger   on app.pass_blocks  for select to owner_migrator using (pg_trigger_depth() > 0);
create policy outbox_edge on app.outbox_events for insert to owner_migrator with check (topic in ('edge.purge', 'edge.block') and pg_trigger_depth() > 0);
revoke all on function app.pass_lock(uuid) from public;
grant execute on function app.pass_lock(uuid) to app_user;
revoke all on function app.reseal(uuid, uuid), app.episode_left(), app.drama_left(), app.asset_left(), app.edge_purge(uuid, jsonb), app.edge_blocks_changed(),
  app.free_changed(), app.pass_blocked(), app.session_passes_end() from public;
