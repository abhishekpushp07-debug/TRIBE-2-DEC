drop function app.uploads_cleared(uuid[]);
drop function app.claim_dead_uploads();
drop policy media_sweep on app.media_assets;
drop index app.media_assets_open_idx;
revoke update (checksums, expires_at) on app.media_assets from app_user;
alter table app.media_assets drop column cleared_at, drop column joining_at, drop column granted_at, drop column start_id, drop column content_type,
  alter column expires_at set default now() + interval '2 days';
