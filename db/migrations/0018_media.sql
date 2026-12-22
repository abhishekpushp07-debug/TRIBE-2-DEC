-- VD phase 2 · Media: uploads, jobs, safety verdicts. Bytes never pass through the API; masters stay in the private bucket.
create table app.media_assets (
  id           uuid primary key default uuidv7(),
  owner_id     uuid not null references app.accounts (id),
  drama_id     uuid not null references app.dramas (id),
  episode_id   uuid references app.episodes (id),
  kind         text not null check (kind in ('episode', 'trailer', 'cover')),
  state        text not null default 'uploading' check (state in ('uploading', 'queued', 'processing', 'review', 'ready', 'rejected', 'failed', 'expired')),
  reason       text check (reason ~ '^[A-Z][A-Z_]{1,40}$'),               -- the one thing that blocks it, for the creator
  bytes        bigint not null check (bytes between 1 and 4294967296),
  checksums    text[] not null,                                            -- SHA-256 of each part, base64
  object_key   text not null unique,
  upload_id    text,
  generation   integer not null default 1,                                 -- raised by every retry; an older result is refused
  sha256       text check (sha256 ~ '^[0-9a-f]{64}$'),
  duration_ms  integer check (duration_ms > 0),
  width        integer check (width > 0),
  height       integer check (height > 0),
  package      text unique check (package ~ '^[0-9a-f]{32}$'),             -- the unguessable address of the finished stream
  digest       text check (digest ~ '^[0-9a-f]{64}$'),                     -- over every file of the package
  manifest     jsonb,                                                      -- renditions, covers, captions; public fields only
  expires_at   timestamptz not null default now() + interval '2 days',     -- an unfinished upload
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, drama_id),
  unique (id, episode_id),
  check ((kind = 'episode') = (episode_id is not null)),
  check (state <> 'ready' or (package is not null and digest is not null and manifest is not null and sha256 is not null)),
  check (state not in ('review', 'rejected', 'failed') or reason is not null)
);
create index media_assets_owner_idx on app.media_assets (owner_id, created_at desc);
create index media_assets_drama_idx on app.media_assets (drama_id);
create index media_assets_episode_idx on app.media_assets (episode_id);
create index media_assets_sha_idx on app.media_assets (sha256);
create index media_assets_expiry_idx on app.media_assets (expires_at) where state = 'uploading';

-- A file can only serve the episode or drama it was uploaded for.
alter table app.episodes add column media_id uuid, add foreign key (media_id, id) references app.media_assets (id, episode_id);
alter table app.dramas add column cover_id uuid, add column trailer_id uuid,
  add foreign key (cover_id, id) references app.media_assets (id, drama_id), add foreign key (trailer_id, id) references app.media_assets (id, drama_id);
create index episodes_media_idx on app.episodes (media_id, id);
create index dramas_cover_idx on app.dramas (cover_id, id);
create index dramas_trailer_idx on app.dramas (trailer_id, id);

-- One row per unit of heavy work. A claim raises attempt; every write by a worker names the attempt it holds.
create table app.media_jobs (
  id          uuid primary key default uuidv7(),
  asset_id    uuid not null references app.media_assets (id) on delete cascade,
  generation  integer not null,
  kind        text not null check (kind ~ '^[a-z][a-z_]{1,19}$'),          -- what to do: the file's own kind; later sound tracks and caption drafts
  line        text not null generated always as (case kind when 'cover' then 'quick' else 'long' end) stored,  -- a cover takes a second, an episode minutes
  owner_id    uuid not null references app.accounts (id),                  -- creators take turns
  place       integer not null default 0,                                  -- the episode's number: the free ones go first
  state       text not null default 'queued' check (state in ('queued', 'leased', 'done', 'dead')),
  step        text not null default 'waiting' check (step in ('waiting', 'download', 'inspect', 'judge', 'convert', 'pack', 'verify', 'finished')),
  percent     integer not null default 0 check (percent between 0 and 100),
  attempt     integer not null default 0,
  run_after   timestamptz not null default now(),
  leased_by   text,
  lease_until timestamptz,
  claimed_at  timestamptz,
  last_error  text,
  created_at  timestamptz not null default now(),
  unique (asset_id, generation, kind),
  check ((state = 'leased') = (leased_by is not null and lease_until is not null))
);
create index media_jobs_queued_idx on app.media_jobs (line, owner_id, place, id) where state = 'queued';
create index media_jobs_turn_idx on app.media_jobs (owner_id, claimed_at);
create index media_jobs_leased_idx on app.media_jobs (lease_until, id) where state = 'leased';

create function app.place_job() returns trigger language plpgsql set search_path = '' as $$
begin
  select coalesce(new.kind, m.kind), m.owner_id, coalesce(e.number, 0) into new.kind, new.owner_id, new.place
    from app.media_assets m left join app.episodes e on e.id = m.episode_id where m.id = new.asset_id;
  return new;
end $$;
create trigger place_job before insert on app.media_jobs for each row execute function app.place_job();

-- Every verdict on one exact file, by the machine or a person. Append-only; the newest one by a person wins.
create table app.safety_verdicts (
  id         uuid primary key default uuidv7(),
  asset_id   uuid not null references app.media_assets (id) on delete cascade,
  sha256     text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  verdict    text not null check (verdict in ('pass', 'review', 'block')),
  judge      text not null check (length(judge) between 1 and 80),         -- model and version, or staff
  policy     text not null check (length(policy) between 1 and 40),
  worst      real not null check (worst between 0 and 1),
  frames     jsonb not null default '[]'::jsonb,                           -- [{ms, score}] of the worst frames
  staff_id   uuid references app.accounts (id),
  created_at timestamptz not null default now()
);
create index safety_verdicts_asset_idx on app.safety_verdicts (asset_id, created_at desc);
create index safety_verdicts_staff_idx on app.safety_verdicts (staff_id);

-- Release needs a ready file of this very episode. ready is only reachable with a pass verdict (the worker checks it).
create function app.guard_media() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.state = 'published' and not exists (select from app.media_assets m where m.id = new.media_id and m.state = 'ready') then
    raise exception 'the video is not ready' using errcode = 'TR004';
  end if;
  return new;
end $$;
create trigger guard_media before update of state, media_id on app.episodes for each row execute function app.guard_media();

alter table app.media_assets    enable row level security; alter table app.media_assets    force row level security;
alter table app.media_jobs      enable row level security; alter table app.media_jobs      force row level security;
alter table app.safety_verdicts enable row level security; alter table app.safety_verdicts force row level security;
create policy media_owner on app.media_assets for all to app_user using (owner_id = (select app.me()))
  with check (owner_id = (select app.me()) and exists (select from app.dramas d where d.id = drama_id and d.owner_id = (select app.me())));
-- The public may read a ready file's manifest only through a drama it can see; the package of a locked episode is a
-- column the public answer never selects, and the edge asks for a pass anyway.
create policy media_public on app.media_assets for select to app_user
  using (state = 'ready' and exists (select from app.dramas d where d.id = drama_id and d.state = 'published' and not d.held));
create policy jobs_owner_read on app.media_jobs for select to app_user
  using (exists (select from app.media_assets m where m.id = asset_id and m.owner_id = (select app.me())));
create policy jobs_owner_add on app.media_jobs for insert to app_user
  with check (state = 'queued' and exists (select from app.media_assets m where m.id = asset_id and m.owner_id = (select app.me()) and m.generation = media_jobs.generation));
create policy media_worker   on app.media_assets    for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy jobs_worker    on app.media_jobs      for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy verdict_worker on app.safety_verdicts for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, insert (id, owner_id, drama_id, episode_id, kind, bytes, checksums, object_key), update (upload_id, state, reason, generation, updated_at) on app.media_assets to app_user;
grant select (id, asset_id, generation, state, step, percent), insert (asset_id, generation) on app.media_jobs to app_user;
grant update (media_id) on app.episodes to app_user;
grant update (cover_id, trailer_id) on app.dramas to app_user;
grant select, update on app.media_assets, app.media_jobs to app_worker;
grant insert on app.media_jobs to app_worker;
grant select, insert on app.safety_verdicts to app_worker;
-- The owner can move a file only into queued (finish or retry) or expired (cancel); every other state is the worker's.
create policy media_owner_moves on app.media_assets as restrictive for update to app_user using (state in ('uploading', 'failed')) with check (state in ('uploading', 'queued', 'expired'));
