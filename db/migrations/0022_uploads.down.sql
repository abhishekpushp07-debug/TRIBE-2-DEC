drop function app.uploads_cleared(uuid[]);
drop function app.claim_dead_uploads();
drop policy media_sweep on app.media_assets;
alter table app.media_assets drop column cleared_at, drop column content_type;
