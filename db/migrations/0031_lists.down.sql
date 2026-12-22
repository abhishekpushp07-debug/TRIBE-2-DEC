drop trigger guard_lists on app.marks;
drop table app.playlist_items, app.playlists;
drop function app.guard_lists();
drop function app.list_code();
drop policy dramas_gone on app.dramas;
drop function app.gone_reason(uuid);
