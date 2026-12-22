-- VD-202 to VD-205 · Up to 100 uploads in one call, four that travel at once, seven days from the last part, and the sweep.
-- The checksum of a part is written down when its address is asked for: a cheap phone cannot read 4 GB before the first byte.
alter table app.media_assets
  add column content_type text check (content_type in ('video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska',
    'image/jpeg', 'image/png', 'image/webp')),
  add column start_id uuid,                                                -- the first upload of the call that started this one
  add column granted_at timestamptz,                                       -- the last signed addresses: it travels for 15 minutes after them
  add column joining_at timestamptz,                                       -- the store was asked to join the parts: until it ends they are gone and no file is there
  add column cleared_at timestamptz,                                       -- the sweep has removed all of it from the store
  alter column expires_at set default now() + interval '7 days';
grant insert (content_type, start_id), update (checksums, granted_at, joining_at, expires_at) on app.media_assets to app_user;
create index media_assets_open_idx on app.media_assets (owner_id) where state = 'uploading';
create index media_assets_uncleared_idx on app.media_assets (updated_at) where state = 'expired' and cleared_at is null;

-- The API has no worker login, so the sweep runs behind two functions. They reach dead uploads only, for the API's login only.
create policy media_sweep on app.media_assets for all to owner_migrator
  using (session_user = 'app_user' and state in ('uploading', 'expired'))
  with check (session_user = 'app_user' and state = 'expired');

-- A signed address lives 15 minutes and may be signed some seconds after the end, so an upload that died 30 minutes ago can
-- receive nothing more: what the sweep removes then stays removed. updated_at is the lease: a process that dies leaves its
-- uploads to the next one, 30 minutes later.
create function app.claim_dead_uploads() returns table (id uuid, object_key text)
language sql security definer set search_path = '' as $$
  with dead as materialized (
    select m.id from app.media_assets m
    where (m.state = 'uploading' and m.expires_at < now() - interval '30 minutes')
      or (m.state = 'expired' and m.cleared_at is null and m.updated_at < now() - interval '30 minutes')
    limit 100 for update skip locked
  )
  update app.media_assets m set state = 'expired', updated_at = now() from dead where m.id = dead.id
  returning m.id, m.object_key
$$;
create function app.uploads_cleared(p_ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  update app.media_assets set cleared_at = now() where id = any (p_ids) and state = 'expired'
$$;
revoke all on function app.claim_dead_uploads(), app.uploads_cleared(uuid[]) from public;
grant execute on function app.claim_dead_uploads(), app.uploads_cleared(uuid[]) to app_user;
