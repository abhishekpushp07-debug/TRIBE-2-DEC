-- VD-106, VD-107, VD-110, VD-115 · What the catalogue needs beyond 0017: reserved handles, suspension, one table of moves.

-- Names that would pass for the platform, the state or a bank. The API answers "taken" and never says why.
alter table app.handles add constraint handles_reserved check (
  handle !~ '(^|_)(tribe|admin|administrator|official|support|moderator|staff)(_|$)'
  and handle <> all (array['about', 'account', 'accounts', 'api', 'app', 'billing', 'channel', 'contact', 'copyright', 'drama', 'episode', 'explore',
    'feed', 'grievance', 'help', 'home', 'legal', 'login', 'logout', 'news', 'null', 'password', 'payments', 'press', 'privacy', 'public', 'root',
    'safety', 'search', 'security', 'settings', 'signin', 'signup', 'system', 'team', 'terms', 'undefined', 'www',
    'aadhaar', 'cert_in', 'government', 'govt', 'hdfc', 'icici', 'incometax', 'npci', 'pmo', 'police', 'rbi', 'sbi', 'uidai', 'upi']));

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

-- If-Match compares revision, so every change an owner can see raises it, whoever makes it.
create function app.raise_revision() returns trigger language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end $$;
create trigger raise_revision before update of title, synopsis, language, genres, rating, descriptors, ai_made, free_episodes, completed, state, release_at
  on app.dramas for each row execute function app.raise_revision();
create trigger raise_revision before update of number, season, title, state, release_at on app.episodes for each row execute function app.raise_revision();

-- A drama that never went out can be deleted with its slots and files; the API queues drama.deleted for the stored bytes.
alter table app.episodes drop constraint episodes_drama_id_fkey,
  add constraint episodes_drama_id_fkey foreign key (drama_id) references app.dramas (id) on delete cascade;
alter table app.media_assets drop constraint media_assets_drama_id_fkey,
  add constraint media_assets_drama_id_fkey foreign key (drama_id) references app.dramas (id) on delete cascade;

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
      and g.revoked_at is null and (g.valid_until is null or g.valid_until > now())) mine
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
create policy share_codes_owner on app.share_codes for insert to app_user
  with check (exists (select from app.dramas d where d.id = drama_id and d.owner_id = (select app.me()))
    and (episode_id is null or exists (select from app.episodes e where e.id = episode_id and e.drama_id = share_codes.drama_id)));
create policy share_codes_worker on app.share_codes for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, insert (drama_id, episode_id) on app.share_codes to app_user, app_worker;
revoke all on function app.share_code() from public;
grant execute on function app.share_code() to app_user, app_worker;

create function app.make_share_code() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'dramas' then
    insert into app.share_codes (drama_id) values (new.id) on conflict (drama_id, episode_id) do nothing;
  else
    insert into app.share_codes (drama_id, episode_id) values (new.drama_id, new.id) on conflict (drama_id, episode_id) do nothing;
  end if;
  return null;
end $$;
create trigger make_share_code after update of state on app.dramas for each row
  when (new.state = 'published' and old.state <> 'published') execute function app.make_share_code();
create trigger make_share_code after update of state on app.episodes for each row
  when (new.state = 'published' and old.state <> 'published') execute function app.make_share_code();
