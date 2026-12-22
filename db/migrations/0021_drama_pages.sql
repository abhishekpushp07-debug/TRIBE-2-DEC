-- VD-104, VD-111, VD-115, VD-117, VD-120 · Trailers by season, the lines every grant leaves behind, and how a change of what
-- the public sees is told: one event for it, and one short code to share it. The access rule of 0017, asked once a drama.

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

-- A drama that never went out can be deleted with its slots and files; the API queues drama.deleted for the stored bytes.
alter table app.episodes drop constraint episodes_drama_id_fkey,
  add constraint episodes_drama_id_fkey foreign key (drama_id) references app.dramas (id) on delete cascade;
alter table app.media_assets drop constraint media_assets_drama_id_fkey,
  add constraint media_assets_drama_id_fkey foreign key (drama_id) references app.dramas (id) on delete cascade;

-- A grant has a first moment as well as a last, the version of the offer it was given under, and the reason of its last
-- move. The record outlives the account, without the person.
alter table app.grants
  add column valid_from   timestamptz not null default now(),
  add column plan_version text check (char_length(plan_version) between 1 and 64),
  add column why          text check (char_length(why) between 1 and 200),
  alter column account_id drop not null,
  drop constraint grants_account_id_fkey,
  add constraint grants_account_id_fkey foreign key (account_id) references app.accounts (id) on delete set null;

-- The access rule of 0017, asked once for a whole drama: 500 episodes cost one look at the grants, not 500. One rule, two
-- forms: episode_access is the same answer for one episode. No row: the caller may not know the episode exists.
create function app.drama_access(p_drama uuid, p_episode uuid default null) returns table (episode_id uuid, number integer, access text)
language sql stable set search_path = '' as $$
  select e.id, e.number, case
    when e.number <= d.free_episodes then 'free'
    when d.owner_id = (select app.me()) or mine.whole or e.id = any (mine.episodes) then 'granted'
    else 'locked' end
  from app.dramas d
  cross join lateral (select coalesce(bool_or(g.episode_id is null), false) as whole, coalesce(array_agg(g.episode_id), '{}') as episodes
    from app.grants g where g.account_id = (select app.me()) and g.drama_id = d.id
      and g.revoked_at is null and g.valid_from <= now() and (g.valid_until is null or g.valid_until > now())) mine
  join app.episodes e on e.drama_id = d.id
  where d.id = p_drama and d.state = 'published' and not d.held and e.state = 'published' and not e.held and (p_episode is null or e.id = p_episode)
$$;
create or replace function app.episode_access(p_episode uuid) returns text language sql stable set search_path = '' as $$
  select a.access from app.drama_access((select e.drama_id from app.episodes e where e.id = p_episode), p_episode) a
$$;
revoke all on function app.drama_access(uuid, uuid) from public;
grant execute on function app.drama_access(uuid, uuid) to app_user;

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
-- They run as the migrator, as those of 0020 do.
create function app.page_changed(p_subject uuid, p_kind text, p_channel uuid) returns void language sql set search_path = '' as $$
  insert into app.outbox_events (topic, op_key, subject_id, payload)
    values ('page.changed', 'page.changed:' || p_subject || ':' || pg_current_xact_id(), p_subject, jsonb_build_object('kind', p_kind, 'channel', p_channel))
    on conflict (op_key) do nothing $$;
create policy outbox_pages_write on app.outbox_events for insert to owner_migrator with check (topic = 'page.changed' and pg_trigger_depth() > 0);
create policy outbox_pages_once  on app.outbox_events for select to owner_migrator using (topic = 'page.changed' and pg_trigger_depth() > 0);
create policy outbox_pages_heard on app.outbox_events for select to app_user using (topic = 'page.changed' and created_at > now() - interval '2 minutes');
grant select (topic, subject_id, created_at) on app.outbox_events to app_user;
create index outbox_events_pages_idx on app.outbox_events (created_at) where topic = 'page.changed';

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
  when (((old.state = 'active' and not old.held) or (new.state = 'active' and not new.held))
    and (old.name, old.bio, old.state, old.held) is distinct from (new.name, new.bio, new.state, new.held))
  execute function app.page_channel();
create trigger page_channel after insert or update of current on app.handles for each row execute function app.page_channel();

-- VD-120: one short code for each drama and episode, made at its first release and kept for good. 50 random bits, in
-- letters nobody misreads (no i, l, o, u).
create function app.share_code() returns text language sql volatile set search_path = '' as $$
  select string_agg(substr('0123456789abcdefghjkmnpqrstvwxyz', (get_byte(r.bytes, i) & 31) + 1, 1), '')
  from (select uuid_send(gen_random_uuid()) as bytes) r, unnest(array[0, 1, 2, 3, 4, 5, 9, 10, 11, 12]) i -- 6 and 8 hold fixed bits
$$;
create table app.share_codes (
  code       text primary key default app.share_code() check (code ~ '^[0-9a-hjkmnp-tv-z]{10}$'),
  drama_id   uuid not null references app.dramas (id) on delete cascade,
  episode_id uuid references app.episodes (id) on delete cascade, -- null: the drama itself
  created_at timestamptz not null default now(),
  unique nulls not distinct (drama_id, episode_id)
);
create index share_codes_episode_idx on app.share_codes (episode_id);
alter table app.share_codes enable row level security; alter table app.share_codes force row level security;
-- The rows of dramas and episodes this caller may see decide which codes it may see.
create policy share_codes_public on app.share_codes for select to app_user
  using (exists (select from app.dramas d where d.id = drama_id) and (episode_id is null or exists (select from app.episodes e where e.id = episode_id)));
create policy share_codes_worker on app.share_codes for select to app_worker using ((select app.worker_id()) is not null);
-- Codes are made by the trigger alone. It runs as the migrator, which row security also binds: open only inside a trigger.
create policy share_codes_maker on app.share_codes for all to owner_migrator using (pg_trigger_depth() > 0) with check (pg_trigger_depth() > 0);
grant select on app.share_codes to app_user, app_worker;

create function app.make_share_code() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'dramas' then
    insert into app.share_codes (drama_id) values (new.id) on conflict (drama_id, episode_id) do nothing;
  else
    insert into app.share_codes (drama_id, episode_id) values (new.drama_id, new.id) on conflict (drama_id, episode_id) do nothing;
  end if;
  return null;
end $$;
revoke all on function app.share_code(), app.make_share_code() from public;
create trigger make_share_code after update of state on app.dramas for each row
  when (new.state = 'published' and old.state <> 'published') execute function app.make_share_code();
create trigger make_share_code after update of state on app.episodes for each row
  when (new.state = 'published' and old.state <> 'published') execute function app.make_share_code();
-- A code whose target is away is still known, so its link can say why.
create policy share_codes_away on app.share_codes for select to app_user
  using (exists (select from app.departures x where x.id in (share_codes.drama_id, share_codes.episode_id)));

-- When the page of a drama changes by itself: its next release. One that is ten seconds late waits for something else.
create function app.next_release(p_drama uuid) returns timestamptz language sql stable security definer set search_path = '' as $$
  select min(release_at) from app.episodes where drama_id = p_drama and state = 'scheduled' and release_at > now() - interval '10 seconds' $$;
create policy episodes_clock on app.episodes for select to owner_migrator using (state = 'scheduled' and session_user = 'app_user');
revoke all on function app.page_changed(uuid, text, uuid), app.page_drama(), app.page_episode(), app.page_media(), app.page_channel(),
  app.next_release(uuid) from public;
grant execute on function app.next_release(uuid) to app_user;
