-- VD-307 · Taking a video back. A signed address outlives a hide, so whatever leaves the public state gets a new unguessable
-- folder in the same transaction; the worker moves the files there, deletes the old folder and empties the edge.
-- Triggers do it, so no code path and no hand-written update can forget it.
create function app.reseal(p_drama uuid, p_asset uuid) returns void language plpgsql set search_path = '' as $$
declare v_moves jsonb;
begin
  with old as (select id, package from app.media_assets where drama_id = p_drama and package is not null and (p_asset is null or id = p_asset) order by id for update),
    new as (update app.media_assets m set package = replace(gen_random_uuid()::text, '-', '') from old where m.id = old.id returning m.id, m.package)
  select jsonb_object_agg(old.package, new.package) into v_moves from old join new using (id);
  if v_moves is not null then
    insert into app.outbox_events (topic, op_key, subject_id, payload) values ('edge.purge', 'edge.purge:' || gen_random_uuid(), p_drama, jsonb_build_object('moves', v_moves));
  end if;
end $$;

create function app.episode_left() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform app.reseal(old.drama_id, old.media_id); return null; end $$;
create trigger episode_left after update of state, held, media_id on app.episodes for each row
  when (old.state = 'published' and not old.held and old.media_id is not null and (new.state <> 'published' or new.held or new.media_id is distinct from old.media_id))
  execute function app.episode_left();

create function app.drama_left() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.state <> 'published' or new.held then perform app.reseal(old.id, null); return null; end if;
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
  insert into app.outbox_events (topic, op_key, subject_id, payload)
    values ('edge.purge', 'edge.purge:' || gen_random_uuid(), old.drama_id, jsonb_build_object('moves', jsonb_build_object(old.package, null)));
  return null;
end $$;
create trigger asset_left after update of state, package on app.media_assets for each row
  when (pg_trigger_depth() = 0 and old.state = 'ready' and old.package is not null and (new.state <> 'ready' or new.package is distinct from old.package))
  execute function app.asset_left();

-- Cutting one viewer off. A pass carries app.pass_id(viewer); the worker writes the blocked ids to a file the edge reads.
-- A viewer is an account id or a guest id, so there is no foreign key.
create table app.pass_blocks (
  viewer_id  uuid primary key,
  reason     text not null check (reason ~ '^[A-Z][A-Z_]{1,40}$'),
  until      timestamptz not null default 'infinity',
  created_at timestamptz not null default now()
);
create function app.pass_id(p_viewer uuid) returns text language sql immutable strict parallel safe set search_path = '' as $$
  select left(encode(sha256(convert_to(p_viewer::text || ':pass', 'UTF8')), 'hex'), 16) $$;
create function app.pass_block_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app.outbox_events (topic, op_key) values ('edge.block', 'edge.block:' || gen_random_uuid());
  return null;
end $$;
create trigger pass_block_changed after insert or update or delete on app.pass_blocks for each statement execute function app.pass_block_changed();

alter table app.pass_blocks enable row level security; alter table app.pass_blocks force row level security;
create policy blocks_own    on app.pass_blocks for select to app_user using (viewer_id in ((select app.me()), (select app.viewer_id())));
create policy blocks_worker on app.pass_blocks for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select on app.pass_blocks to app_user;
grant select, insert, update, delete on app.pass_blocks to app_worker;

-- The trigger functions run as the migrator, which row security also binds: these rows open only from inside a trigger.
create policy media_reseal on app.media_assets for all to owner_migrator using (pg_trigger_depth() > 0) with check (pg_trigger_depth() > 0);
create policy outbox_edge on app.outbox_events for insert to owner_migrator with check (topic in ('edge.purge', 'edge.block') and pg_trigger_depth() > 0);
revoke all on function app.reseal(uuid, uuid), app.episode_left(), app.drama_left(), app.asset_left(), app.pass_block_changed(), app.pass_id(uuid) from public;
grant execute on function app.pass_id(uuid) to app_worker;
