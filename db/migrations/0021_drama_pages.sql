-- VD-111, VD-117 · Trailers by season, and the lines every grant leaves behind.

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
