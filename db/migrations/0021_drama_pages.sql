-- VD-104, VD-109, VD-111, VD-115, VD-117 · Trailers by season, the lines every grant leaves behind, and how a change of what
-- the public sees is told: one event, and one reason for what is gone.

-- One trailer for each season; dramas.trailer_id stays the trailer of the drama itself.
create table app.season_trailers (
  drama_id uuid not null references app.dramas (id) on delete cascade,
  season   integer not null check (season between 1 and 50),
  media_id uuid not null,
  primary key (drama_id, season),
  foreign key (media_id, drama_id) references app.media_assets (id, drama_id) on delete cascade
);
create index season_trailers_media_idx on app.season_trailers (media_id, drama_id);
alter table app.season_trailers enable row level security; alter table app.season_trailers force row level security;
create policy season_trailers_public on app.season_trailers for select to app_user
  using (exists (select from app.media_assets m where m.id = media_id and m.state = 'ready'));
create policy season_trailers_owner  on app.season_trailers for all to app_user using (app.edits_drama(drama_id)) with check (app.edits_drama(drama_id));
create policy season_trailers_worker on app.season_trailers for all to app_worker
  using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, delete, insert (drama_id, season, media_id), update (media_id) on app.season_trailers to app_user;
grant select, insert, update on app.season_trailers to app_worker;

-- What happened to each grant, by whom and why. Written by the trigger alone, never changed, so a sum over it always adds up.
create table app.grant_events (
  id          uuid primary key default uuidv7(),
  grant_id    uuid not null references app.grants (id),
  move        text not null check (move in ('given', 'changed', 'taken_back')),
  valid_from  timestamptz not null,
  valid_until timestamptz,
  revoked_at  timestamptz,
  by_login    text not null,
  why         text,
  created_at  timestamptz not null default now()
);
create index grant_events_grant_idx on app.grant_events (grant_id, id);
create function app.write_grant_event() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_was timestamptz; v_move text := 'given';
begin
  if tg_op = 'UPDATE' then
    if (new.valid_from, new.valid_until, new.revoked_at) is not distinct from (old.valid_from, old.valid_until, old.revoked_at) then return null; end if;
    v_was := old.revoked_at;
    if new.revoked_at is null and v_was is null then v_move := 'changed'; end if;
  end if;
  if new.revoked_at is not null then v_move := 'taken_back'; end if;
  insert into app.grant_events (grant_id, move, valid_from, valid_until, revoked_at, by_login, why)
    values (new.id, v_move, new.valid_from, new.valid_until, new.revoked_at, coalesce(app.worker_id(), session_user::text), new.why);
  return null;
end $$;
revoke all on function app.write_grant_event() from public;
create trigger write_grant_event after insert or update of valid_from, valid_until, revoked_at on app.grants
  for each row execute function app.write_grant_event();
alter table app.grant_events enable row level security; alter table app.grant_events force row level security;
create policy grant_events_reader on app.grant_events for select to app_user using (exists (select from app.grants g where g.id = grant_id));
create policy grant_events_worker on app.grant_events for select to app_worker using ((select app.worker_id()) is not null);
create policy grant_events_writer on app.grant_events for insert to owner_migrator with check (pg_trigger_depth() > 0);
grant select on app.grant_events to app_user, app_worker;
select app.make_append_only('app.grant_events');

-- Every change of what the public sees writes one event for its drama or channel in the same transaction, however many rows
-- moved. The API drops its copies when it hears one; the worker empties the edge. Triggers write them, so no path forgets.
-- They run as the migrator, which row security also binds: the policies below open only inside a trigger.
create function app.page_changed(p_subject uuid, p_kind text, p_channel uuid) returns void language sql set search_path = '' as $$
  insert into app.outbox_events (topic, op_key, subject_id, payload)
    values ('page.changed', 'page.changed:' || p_subject || ':' || pg_current_xact_id(), p_subject, jsonb_build_object('kind', p_kind, 'channel', p_channel))
    on conflict (op_key) do nothing $$;
create policy outbox_pages_write on app.outbox_events for insert to owner_migrator with check (topic = 'page.changed' and pg_trigger_depth() > 0);
create policy outbox_pages_once  on app.outbox_events for select to owner_migrator using (topic = 'page.changed' and pg_trigger_depth() > 0);
create policy outbox_pages_heard on app.outbox_events for select to app_user using (topic = 'page.changed' and created_at > now() - interval '2 minutes');
grant select (topic, subject_id, created_at) on app.outbox_events to app_user;
create index outbox_events_pages_idx on app.outbox_events (created_at) where topic = 'page.changed';
create policy dramas_pages   on app.dramas   for select to owner_migrator using (pg_trigger_depth() > 0);
create policy episodes_pages on app.episodes for select to owner_migrator using (pg_trigger_depth() > 0);

create function app.page_drama() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform app.page_changed(new.id, 'drama', new.channel_id); return null; end $$;
create trigger page_drama after update on app.dramas for each row
  when (((old.state = 'published' and not old.held) or (new.state = 'published' and not new.held))
    and (old.title, old.synopsis, old.language, old.genres, old.rating, old.descriptors, old.ai_made, old.free_episodes, old.completed,
        old.planned_episodes, old.listed, old.next_drama_id, old.cover_id, old.trailer_id, old.state, old.held)
      is distinct from (new.title, new.synopsis, new.language, new.genres, new.rating, new.descriptors, new.ai_made, new.free_episodes, new.completed,
        new.planned_episodes, new.listed, new.next_drama_id, new.cover_id, new.trailer_id, new.state, new.held))
  execute function app.page_drama();

create function app.page_episode() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.page_changed(d.id, 'drama', d.channel_id) from app.dramas d where d.id = new.drama_id and d.state = 'published' and not d.held;
  return null;
end $$;
create trigger page_episode after update on app.episodes for each row
  when (((old.state = 'published' and not old.held) or (new.state = 'published' and not new.held))
    and (old.number, old.season, old.title, old.synopsis, old.media_id, old.state, old.held)
      is distinct from (new.number, new.season, new.title, new.synopsis, new.media_id, new.state, new.held))
  execute function app.page_episode();

create function app.page_media() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.page_changed(d.id, 'drama', d.channel_id) from app.dramas d where d.id = new.drama_id and d.state = 'published' and not d.held
    and (new.id in (d.cover_id, d.trailer_id)
      or exists (select from app.episodes e where e.id = new.episode_id and e.media_id = new.id and e.state = 'published' and not e.held));
  return null;
end $$;
create trigger page_media after update on app.media_assets for each row
  when ((old.state = 'ready' or new.state = 'ready')
    and (old.state, old.package, old.manifest, old.duration_ms) is distinct from (new.state, new.package, new.manifest, new.duration_ms))
  execute function app.page_media();

create function app.page_channel() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_channel uuid;
begin
  if tg_table_name = 'channels' then v_channel := new.id; else v_channel := new.channel_id; end if;
  perform app.page_changed(v_channel, 'channel', v_channel);
  return null;
end $$;
create trigger page_channel after update on app.channels for each row
  when ((old.state = 'active' or new.state = 'active') and (old.name, old.bio, old.state) is distinct from (new.name, new.bio, new.state))
  execute function app.page_channel();
create trigger page_channel after insert or update of current on app.handles for each row execute function app.page_channel();

-- Rulings 20 and 43: a drama or an episode that was public and is not any more says why in one plain word, and nothing else.
-- Hidden or held is "unavailable": nobody is told that something is being checked. by_law is written by the platform with a
-- removal. "creator" is for what its creator took back for good; no state means that yet. A row stands while it is away.
alter table app.dramas   add column by_law boolean not null default false;
alter table app.episodes add column by_law boolean not null default false;
create table app.departures (
  id       uuid primary key,                                                 -- the drama or the episode
  drama_id uuid not null references app.dramas (id) on delete cascade,
  reason   text not null check (reason in ('creator', 'rules', 'legal', 'unavailable')),
  left_at  timestamptz not null default now()
);
create index departures_drama_idx on app.departures (drama_id);
create function app.write_departure(p_id uuid, p_drama uuid, p_reason text) returns void language plpgsql set search_path = '' as $$
begin
  if p_reason is null then delete from app.departures where id = p_id; return; end if;
  insert into app.departures as x (id, drama_id, reason) values (p_id, p_drama, p_reason)
    on conflict (id) do update set reason = excluded.reason where x.reason <> excluded.reason;
end $$;
create function app.drama_away() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.write_departure(new.id, new.id, case when new.state = 'published' and not new.held then null
    when new.state = 'removed' and new.by_law then 'legal' when new.state = 'removed' or new.suspended then 'rules' else 'unavailable' end);
  return null;
end $$;
create trigger drama_away after update of state, held, suspended, by_law on app.dramas for each row
  when (new.published_at is not null) execute function app.drama_away();
create function app.episode_away() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.write_departure(new.id, new.drama_id, case when new.state = 'published' and not new.held then null
    when new.state = 'removed' and new.by_law then 'legal' when new.state = 'removed' then 'rules' else 'unavailable' end);
  return null;
end $$;
create trigger episode_away after update of state, held, by_law on app.episodes for each row
  when (new.published_at is not null) execute function app.episode_away();
alter table app.departures enable row level security; alter table app.departures force row level security;
create policy departures_public on app.departures for select to app_user
  using (not exists (select from app.dramas d where d.id = departures.id) and not exists (select from app.episodes e where e.id = departures.id));
create policy departures_worker on app.departures for select to app_worker using ((select app.worker_id()) is not null);
create policy departures_writer on app.departures for all to owner_migrator using (pg_trigger_depth() > 0) with check (pg_trigger_depth() > 0);
grant select on app.departures to app_user, app_worker;
-- A code whose target is away is still known, so its link can say why.
create policy share_codes_away on app.share_codes for select to app_user
  using (exists (select from app.departures x where x.id in (share_codes.drama_id, share_codes.episode_id)));

-- When the page of a drama changes by itself: its next release. One that is ten seconds late waits for something else.
create function app.next_release(p_drama uuid) returns timestamptz language sql stable security definer set search_path = '' as $$
  select min(release_at) from app.episodes where drama_id = p_drama and state = 'scheduled' and release_at > now() - interval '10 seconds' $$;
create policy episodes_clock on app.episodes for select to owner_migrator using (state = 'scheduled' and session_user = 'app_user');
revoke all on function app.page_changed(uuid, text, uuid), app.page_drama(), app.page_episode(), app.page_media(), app.page_channel(),
  app.write_departure(uuid, uuid, text), app.drama_away(), app.episode_away(), app.next_release(uuid) from public;
grant execute on function app.next_release(uuid) to app_user;
