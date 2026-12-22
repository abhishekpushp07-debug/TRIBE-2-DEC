-- VD-106, VD-107, VD-110 to VD-120 · What the catalogue needs beyond 0017: handles, suspension, one table of moves, ratings
-- that only rise, episodes that stay free, one access rule and share codes.

-- The one question behind every owner rule in these files: may this caller work on the channel? Team roles are added here.
create function app.edits_channel(p_channel uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.channels c where c.id = p_channel and c.owner_id = (select app.me()) and c.state = 'active') $$;
create function app.edits_drama(p_drama uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.dramas d where d.id = p_drama and app.edits_channel(d.channel_id)) $$;
revoke all on function app.edits_channel(uuid), app.edits_drama(uuid) from public;
grant execute on function app.edits_channel(uuid), app.edits_drama(uuid) to app_user;

-- Names that would pass for the platform, the state or a bank, also with digits and underscores around them. The API answers
-- "taken" and never says why. The first list is refused as any part of a handle, both lists as the whole of it.
alter table app.handles add constraint handles_reserved check (
  not regexp_split_to_array(handle, '[0-9_]+') && array['tribe', 'admin', 'administrator', 'official', 'support', 'moderator', 'staff',
    'aadhaar', 'government', 'govt', 'hdfc', 'icici', 'npci', 'pmo', 'rbi', 'sbi', 'uidai', 'upi']
  and regexp_replace(handle, '[0-9_]+', '', 'g') <> all (array['about', 'account', 'accounts', 'api', 'app', 'billing', 'channel', 'contact',
    'copyright', 'drama', 'episode', 'explore', 'feed', 'grievance', 'help', 'home', 'legal', 'login', 'logout', 'news', 'null', 'password',
    'payments', 'press', 'privacy', 'public', 'root', 'safety', 'search', 'security', 'settings', 'signin', 'signup', 'system', 'team',
    'terms', 'undefined', 'www', 'certin', 'incometax', 'police']));
-- Two channels never hold handles that look the same: o and 0, l and 1, m and rn, doubled letters, underscores.
create extension btree_gist;
create function app.handle_look(p_handle text) returns text language sql immutable strict parallel safe set search_path = '' as $$
  select regexp_replace(replace(translate(p_handle, '01_', 'ol'), 'rn', 'm'), '(.)\1+', '\1', 'g') $$;
alter table app.handles
  add column look text not null generated always as (app.handle_look(handle)) stored,
  add constraint handles_look_excl exclude using gist (look with =, channel_id with <>);

-- Members the later lanes read. planned_episodes null: not said. listed false: every public list leaves it out, its link works.
alter table app.dramas add unique (id, owner_id);
alter table app.dramas
  add column planned_episodes integer check (planned_episodes between 1 and 500),
  add column listed           boolean not null default true,
  add column next_drama_id    uuid,
  add column rating_floor     text check (rating_floor in ('U', 'UA7', 'UA13', 'UA16')), -- set by the platform; the creator cannot go below
  add constraint dramas_next_check check (next_drama_id <> id),
  add constraint dramas_next_drama_id_fkey foreign key (next_drama_id, owner_id) references app.dramas (id, owner_id) on delete set null (next_drama_id);
create index dramas_next_idx on app.dramas (next_drama_id, owner_id);
-- An episode's own rating, or null for the drama's. A rating above U names its reason.
alter table app.episodes
  add column synopsis    text not null default '' check (char_length(synopsis) <= 1000),
  add column rating      text check (rating in ('U', 'UA7', 'UA13', 'UA16')),
  add column descriptors text[] not null default '{}'
    check (descriptors <@ array['violence', 'nudity', 'sex', 'language', 'horror', 'substance', 'themes']),
  add constraint episodes_reasons_check check (rating is null or rating = 'U' or cardinality(descriptors) > 0);
grant update (planned_episodes, listed, next_drama_id) on app.dramas to app_user;
grant update (synopsis, rating, descriptors) on app.episodes to app_user;
-- The reasons of a rating: fear is now called horror; nudity and sex are new. Forced row security would hide the old rows.
alter table app.dramas drop constraint dramas_descriptors_check, no force row level security;
update app.dramas set descriptors = array_replace(descriptors, 'fear', 'horror') where 'fear' = any (descriptors);
alter table app.dramas force row level security, add constraint dramas_descriptors_check
  check (descriptors <@ array['violence', 'nudity', 'sex', 'language', 'horror', 'substance', 'themes']);

-- held is what the public sees. It has two causes that never lift each other: the platform's own hold (restricted) and a
-- channel that is not active (suspended). Whoever writes held writes the platform's hold; only a channel writes suspended.
alter table app.dramas
  add column restricted boolean not null default false,
  add column suspended  boolean not null default false,
  add column release_at timestamptz;
create function app.hold_drama() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.suspended = old.suspended then new.restricted := new.held; end if;
  new.held := new.restricted or new.suspended;
  return new;
end $$;
create trigger hold_drama before update of held, suspended on app.dramas for each row execute function app.hold_drama();
create function app.suspend_dramas() returns trigger language plpgsql set search_path = '' as $$
begin
  update app.dramas set suspended = new.state <> 'active' where channel_id = new.id and suspended = (new.state = 'active');
  return null;
end $$;
create trigger suspend_dramas after update of state on app.channels for each row execute function app.suspend_dramas();
-- A suspended creator reads everything and changes nothing. (0017 already checks the channel when a drama is written.)
create policy channels_active      on app.channels as restrictive for update to app_user using (state = 'active') with check (state = 'active');
create policy handles_active_add   on app.handles  as restrictive for insert to app_user with check (app.edits_channel(channel_id));
create policy handles_active_edit  on app.handles  as restrictive for update to app_user using (app.edits_channel(channel_id)) with check (app.edits_channel(channel_id));
create policy dramas_active        on app.dramas   as restrictive for delete to app_user using (app.edits_channel(channel_id));
create policy episodes_active_add  on app.episodes as restrictive for insert to app_user with check (app.edits_drama(drama_id));
create policy episodes_active_edit on app.episodes as restrictive for update to app_user using (app.edits_drama(drama_id)) with check (app.edits_drama(drama_id));
create policy episodes_active_end  on app.episodes as restrictive for delete to app_user using (app.edits_drama(drama_id));

-- A drama is scheduled as an episode is, and goes out only with every detail set. A rating above U names its reason.
alter table app.dramas
  drop constraint dramas_state_check,
  add constraint dramas_state_check check (state in ('draft', 'scheduled', 'published', 'hidden', 'removed')),
  add constraint dramas_schedule_check check (state <> 'scheduled' or release_at is not null),
  drop constraint dramas_check,
  add constraint dramas_release_check check (state <> 'published' or published_at is not null),
  add constraint dramas_details_check check (state not in ('scheduled', 'published')
    or (rating is not null and ai_made is not null and cardinality(genres) > 0 and (rating = 'U' or cardinality(descriptors) > 0)));
create index dramas_release_idx on app.dramas (release_at) where state = 'scheduled';
grant update (release_at) on app.dramas to app_user;

-- The one table of moves, for dramas and episodes. Only the platform removes and restores; a removed row is closed to its owner.
create function app.guard_move() returns trigger language plpgsql set search_path = '' as $$
declare v_platform boolean := session_user <> 'app_user';
begin
  if old.state = 'removed' and not v_platform then
    raise exception 'removed by the platform' using errcode = 'TR002';
  end if;
  if new.state <> old.state and (old.state, new.state) not in (('draft', 'scheduled'), ('draft', 'published'), ('scheduled', 'draft'),
      ('scheduled', 'published'), ('published', 'hidden'), ('hidden', 'published')) and not (v_platform and 'removed' in (old.state, new.state)) then
    raise exception 'this move is not allowed' using errcode = 'TR005';
  end if;
  -- The first release, set once and never cleared.
  new.published_at := coalesce(old.published_at, new.published_at, case when new.state = 'published' then now() end);
  return new;
end $$;
create trigger guard_move before update on app.dramas   for each row execute function app.guard_move();
create trigger guard_move before update on app.episodes for each row execute function app.guard_move();

-- 0017 let every free episode out at once; the first five come first whatever the free number is.
create or replace function app.guard_episode() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.published_at is not null and (new.number, new.drama_id, new.published_at) is distinct from (old.number, old.drama_id, old.published_at) then
    raise exception 'a released episode keeps its number' using errcode = 'TR001';
  end if;
  if new.state = 'published' and old.state <> 'published' then
    perform from app.dramas where id = new.drama_id for share;               -- the free number cannot move meanwhile
    -- An episode that once went out counts even when it is hidden later: hiding never moves the wall.
    if new.number > 5 and 5 > (select count(*) from app.episodes where drama_id = new.drama_id and number <= 5 and published_at is not null) then
      raise exception 'release episodes 1 to 5 first' using errcode = 'TR003';
    end if;
  end if;
  return new;
end $$;

-- What a creator said in public is final: a rating only rises, a yes to AI stays, an episode that was free stays free. The
-- detail of each refusal is the issue the API sends.
create function app.rating_rank(p_rating text) returns integer language sql immutable parallel safe set search_path = '' as $$
  select coalesce(array_position(array['U', 'UA7', 'UA13', 'UA16'], p_rating), 0) $$;
create function app.guard_details() returns trigger language plpgsql set search_path = '' as $$
declare
  v_creator boolean := session_user = 'app_user';
  v_released boolean := old.published_at is not null;
  v_free integer;
begin
  if v_creator and (app.rating_rank(new.rating) < app.rating_rank(new.rating_floor) and new.rating is distinct from old.rating
      or v_released and app.rating_rank(new.rating) < app.rating_rank(old.rating)) then
    raise exception 'the rating only rises' using errcode = 'TR006', detail = jsonb_build_object('path', 'rating', 'code', 'final');
  end if;
  if app.rating_rank(new.rating) < app.rating_rank(new.rating_floor) then new.rating := new.rating_floor; end if;
  if v_creator and v_released and old.ai_made and new.ai_made is distinct from true then
    raise exception 'a yes to AI stays' using errcode = 'TR006', detail = jsonb_build_object('path', 'ai_made', 'code', 'final');
  end if;
  if new.free_episodes < old.free_episodes then
    select max(number) into v_free from app.episodes where drama_id = new.id and number <= old.free_episodes and published_at is not null;
    if v_free > new.free_episodes then
      raise exception 'these episodes are already free' using errcode = 'TR007',
        detail = jsonb_build_object('path', 'free_episodes', 'code', 'minimum', 'minimum', v_free);
    end if;
  end if;
  return new;
end $$;
create trigger guard_details before update of rating, rating_floor, ai_made, free_episodes on app.dramas
  for each row execute function app.guard_details();
-- An episode rated above its drama lifts the drama as it goes out, in the same transaction, with its reasons.
create function app.lift_rating() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.published_at is not null and session_user = 'app_user' and app.rating_rank(new.rating) < app.rating_rank(old.rating) then
    raise exception 'the rating only rises' using errcode = 'TR006', detail = jsonb_build_object('path', 'rating', 'code', 'final');
  end if;
  update app.dramas d set rating = new.rating, descriptors = array(select distinct unnest(d.descriptors || new.descriptors) order by 1)
    where d.id = new.drama_id and new.state = 'published' and app.rating_rank(d.rating) < app.rating_rank(new.rating);
  return null;
end $$;
create trigger lift_rating after update of state, rating on app.episodes for each row
  when (new.rating is not null or old.rating is not null) execute function app.lift_rating();

-- If-Match compares revision, so every change an owner can see raises it, whoever makes it.
create function app.raise_revision() returns trigger language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end $$;
create trigger raise_revision before update of title, synopsis, language, genres, rating, descriptors, ai_made, free_episodes, completed, state, release_at,
  planned_episodes, listed, next_drama_id, rating_floor on app.dramas for each row execute function app.raise_revision();
create trigger raise_revision before update of number, season, title, synopsis, rating, descriptors, state, release_at
  on app.episodes for each row execute function app.raise_revision();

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
