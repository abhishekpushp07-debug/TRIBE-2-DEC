-- VD-202 and VD-205 · The type a creator declared, and the sweep of dead uploads.
alter table app.media_assets
  add column content_type text check (content_type in ('video/mp4', 'video/quicktime', 'video/webm', 'video/x-matroska',
    'image/jpeg', 'image/png', 'image/webp')),
  add column cleared_at timestamptz;                                       -- the sweep has removed all of it from the store
grant insert (content_type) on app.media_assets to app_user;
create index media_assets_uncleared_idx on app.media_assets (updated_at) where state = 'expired' and cleared_at is null;

-- The API has no worker login, so the sweep runs behind two functions. They reach dead uploads only, for the API's login only.
create policy media_sweep on app.media_assets for all to owner_migrator
  using (session_user = 'app_user' and state in ('uploading', 'expired'))
  with check (session_user = 'app_user' and state = 'expired');

-- A signed address lives 15 minutes, so an upload that died 15 minutes ago can receive nothing more: what the sweep removes
-- then stays removed. updated_at is the lease: a process that dies leaves its uploads to the next one, 15 minutes later.
create function app.claim_dead_uploads() returns table (id uuid, object_key text)
language sql security definer set search_path = '' as $$
  with dead as materialized (
    select m.id from app.media_assets m
    where (m.state = 'uploading' and m.expires_at < now() - interval '15 minutes')
      or (m.state = 'expired' and m.cleared_at is null and m.updated_at < now() - interval '15 minutes')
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
