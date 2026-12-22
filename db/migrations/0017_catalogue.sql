-- VD phase 1 · The drama catalogue: channels, dramas, episodes and access grants.
-- Owner's rule: the first five episodes of every drama are free for everyone, always. dramas.free_episodes cannot go
-- below 5, and an episode number never changes after its first release, so no edit can lock a free episode.

-- The signed-in account with a current epoch, or null. Row security on session_epochs hides a revoked session.
create function app.me() returns uuid language sql stable set search_path = '' as $$ select actor_id from app.session_epochs $$;
revoke all on function app.me() from public;
grant execute on function app.me() to app_user;

create table app.channels (
  id         uuid primary key default uuidv7(),
  owner_id   uuid not null unique references app.accounts (id),
  name       text not null check (char_length(name) between 1 and 60),
  bio        text not null default '' check (char_length(bio) <= 1000),
  state      text not null default 'active' check (state in ('active', 'suspended', 'closed')),
  revision   integer not null default 1,
  created_at timestamptz not null default now()
);

-- One row per handle ever used. The primary key keeps a retired handle with its channel for good.
create table app.handles (
  handle     text primary key check (handle ~ '^[a-z][a-z0-9_]{2,29}$'),
  channel_id uuid not null references app.channels (id),
  current    boolean not null default true,
  created_at timestamptz not null default now()
);
create index handles_channel_idx on app.handles (channel_id);
create unique index handles_current_uidx on app.handles (channel_id) where current;

create table app.dramas (
  id            uuid primary key default uuidv7(),
  channel_id    uuid not null references app.channels (id),
  owner_id      uuid not null references app.accounts (id),
  title         text not null check (char_length(title) between 1 and 120),
  synopsis      text not null default '' check (char_length(synopsis) <= 2000),
  language      text not null check (language in ('hi', 'en', 'bn', 'te', 'mr', 'ta', 'ur', 'gu', 'kn', 'or', 'ml', 'pa', 'as', 'bho')),
  genres        text[] not null default '{}' check (cardinality(genres) <= 3 and genres <@ array['romance', 'family', 'revenge',
                  'thriller', 'crime', 'mystery', 'comedy', 'horror', 'fantasy', 'action', 'youth', 'history', 'devotional', 'social']),
  rating        text check (rating in ('U', 'UA7', 'UA13', 'UA16')),        -- required before release; A is not accepted
  descriptors   text[] not null default '{}' check (descriptors <@ array['violence', 'language', 'fear', 'substance', 'themes']),
  ai_made       boolean,                                                    -- the creator's declaration, required before release
  free_episodes integer not null default 5 check (free_episodes between 5 and 500),
  completed     boolean not null default false,
  state         text not null default 'draft' check (state in ('draft', 'published', 'hidden', 'removed')),
  held          boolean not null default false,                             -- an active restriction (phase 7) hides it whatever the state
  published_at  timestamptz,
  revision      integer not null default 1,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (state <> 'published' or (rating is not null and ai_made is not null and cardinality(genres) > 0 and published_at is not null))
);
create index dramas_channel_idx on app.dramas (channel_id, published_at desc);
create index dramas_owner_idx on app.dramas (owner_id, id);
create index dramas_public_idx on app.dramas (language, published_at desc) where state = 'published' and not held;

create table app.episodes (
  id           uuid primary key default uuidv7(),
  drama_id     uuid not null references app.dramas (id),
  owner_id     uuid not null references app.accounts (id),
  number       integer not null check (number between 1 and 500),           -- counted over the whole drama, all seasons
  season       integer not null default 1 check (season between 1 and 50),  -- a label only
  title        text not null default '' check (char_length(title) <= 120),
  state        text not null default 'draft' check (state in ('draft', 'scheduled', 'published', 'hidden', 'removed')),
  held         boolean not null default false,
  release_at   timestamptz,
  published_at timestamptz,                                                 -- first release; never cleared
  revision     integer not null default 1,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (drama_id, number) deferrable initially immediate,
  check (state <> 'scheduled' or release_at is not null),
  check (state <> 'published' or published_at is not null)
);
create index episodes_owner_idx on app.episodes (owner_id);
create index episodes_release_idx on app.episodes (release_at) where state = 'scheduled';

create function app.guard_episode() returns trigger language plpgsql set search_path = '' as $$
declare v_free integer;
begin
  if old.published_at is not null and (new.number, new.drama_id, new.published_at) is distinct from (old.number, old.drama_id, old.published_at) then
    raise exception 'a released episode keeps its number' using errcode = 'TR001';
  end if;
  if old.state = 'removed' and new.state <> 'removed' and session_user = 'app_user' then
    raise exception 'removed by the platform' using errcode = 'TR002';
  end if;
  if new.state = 'published' and old.state <> 'published' then
    select free_episodes into strict v_free from app.dramas where id = new.drama_id for share;
    -- Free episodes that once went out count even when one is hidden later: hiding never moves the wall.
    if new.number > v_free and 5 > (select count(*) from app.episodes where drama_id = new.drama_id and number <= 5 and published_at is not null) then
      raise exception 'release episodes 1 to 5 first' using errcode = 'TR003';
    end if;
  end if;
  return new;
end $$;
create trigger guard_episode before update on app.episodes for each row execute function app.guard_episode();

-- Access to locked episodes. One row has one source; revoking one source never removes another. No money code here.
create table app.grants (
  id          uuid primary key default uuidv7(),
  account_id  uuid not null references app.accounts (id) on delete cascade,
  drama_id    uuid not null references app.dramas (id),
  episode_id  uuid references app.episodes (id),                            -- null: every episode of the drama
  source      text not null check (source in ('promo', 'staff', 'purchase', 'pass')),
  source_key  text not null check (length(source_key) between 1 and 128),
  valid_until timestamptz,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now(),
  unique (source, source_key)
);
create index grants_reader_idx on app.grants (account_id, drama_id);
create index grants_drama_idx on app.grants (drama_id);
create index grants_episode_idx on app.grants (episode_id);

-- The one access answer: free, granted, locked, or null when the caller may not know the episode exists.
create function app.episode_access(p_episode uuid) returns text language sql stable set search_path = '' as $$
  select case
    when e.number <= d.free_episodes then 'free'
    when e.owner_id = (select app.me()) then 'granted'
    when exists (select from app.grants g where g.account_id = (select app.me()) and g.drama_id = d.id
      and (g.episode_id is null or g.episode_id = e.id) and g.revoked_at is null and (g.valid_until is null or g.valid_until > now())) then 'granted'
    else 'locked' end
  from app.episodes e join app.dramas d on d.id = e.drama_id
  where e.id = p_episode and e.state = 'published' and not e.held and d.state = 'published' and not d.held
$$;
revoke all on function app.episode_access(uuid) from public;
grant execute on function app.episode_access(uuid) to app_user;

alter table app.channels enable row level security; alter table app.channels force row level security;
alter table app.handles  enable row level security; alter table app.handles  force row level security;
alter table app.dramas   enable row level security; alter table app.dramas   force row level security;
alter table app.episodes enable row level security; alter table app.episodes force row level security;
alter table app.grants   enable row level security; alter table app.grants   force row level security;

create policy channels_public on app.channels for select to app_user using (state = 'active');
create policy channels_owner  on app.channels for all to app_user using (owner_id = (select app.me())) with check (owner_id = (select app.me()));
create policy handles_public  on app.handles for select to app_user using (exists (select from app.channels c where c.id = channel_id));
create policy handles_owner   on app.handles for all to app_user
  using (exists (select from app.channels c where c.id = channel_id and c.owner_id = (select app.me())))
  with check (exists (select from app.channels c where c.id = channel_id and c.owner_id = (select app.me())));
create policy dramas_public   on app.dramas for select to app_user using (state = 'published' and not held);
create policy dramas_owner    on app.dramas for all to app_user using (owner_id = (select app.me()))
  with check (owner_id = (select app.me()) and exists (select from app.channels c where c.id = channel_id and c.owner_id = (select app.me()) and c.state = 'active'));
create policy episodes_public on app.episodes for select to app_user
  using (state = 'published' and not held and exists (select from app.dramas d where d.id = drama_id and d.state = 'published' and not d.held));
create policy episodes_owner  on app.episodes for all to app_user using (owner_id = (select app.me()))
  with check (owner_id = (select app.me()) and exists (select from app.dramas d where d.id = drama_id and d.owner_id = (select app.me())));
create policy episodes_keep   on app.episodes as restrictive for delete to app_user using (published_at is null);
create policy dramas_keep     on app.dramas as restrictive for delete to app_user using (published_at is null);
create policy grants_reader   on app.grants for select to app_user using (account_id = (select app.me()));

create policy channels_worker on app.channels for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy dramas_worker   on app.dramas   for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy episodes_worker on app.episodes for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy grants_worker   on app.grants   for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);

-- held, and the removed and suspended states, belong to the platform: app_user has no column grant for held.
grant select, insert (owner_id, name, bio), update (name, bio, revision) on app.channels to app_user;
grant select, insert (handle, channel_id), update (current) on app.handles to app_user;
grant select, delete, insert (channel_id, owner_id, title, synopsis, language, genres, rating, descriptors, ai_made, free_episodes),
  update (title, synopsis, language, genres, rating, descriptors, ai_made, free_episodes, completed, state, published_at, revision, updated_at) on app.dramas to app_user;
grant select, delete, insert (drama_id, owner_id, number, season, title),
  update (number, season, title, state, release_at, published_at, revision, updated_at) on app.episodes to app_user;
grant select on app.grants to app_user;
grant select, update on app.channels, app.dramas, app.episodes to app_worker;
grant select, insert, update on app.grants to app_worker;
