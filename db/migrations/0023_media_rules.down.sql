drop trigger guard_cover on app.dramas;
drop index app.media_assets_review_idx, app.media_jobs_stray_idx;
alter table app.media_jobs drop column package;
drop trigger guard_ready on app.media_assets;
drop function app.guard_cover(), app.decide_media(uuid, text, text, uuid), app.settle_media(uuid), app.guard_ready(), app.media_verdict(uuid, text);
drop trigger keep_ai_label on app.dramas;
drop trigger mark_ai on app.media_assets;
drop function app.keep_ai_label(), app.mark_ai();
alter table app.media_assets drop column ai_marks;
