drop function app.session_about(bytea, text, text);
alter table app.sessions drop column app_version, drop column place;
