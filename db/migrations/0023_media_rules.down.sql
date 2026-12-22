drop trigger keep_ai_label on app.dramas;
drop trigger mark_ai on app.media_assets;
drop function app.keep_ai_label(), app.mark_ai();
alter table app.media_assets drop column ai_marks;
