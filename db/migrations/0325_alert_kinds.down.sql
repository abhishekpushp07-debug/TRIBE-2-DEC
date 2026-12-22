-- Back to two kinds without a switch (0148), and no entry when an episode is out.
drop trigger release_told on app.releases;
drop trigger inbox_wanted on app.inbox;
drop function app.note_live(), app.entry_wanted();
alter table app.inbox no force row level security;
alter table app.alert_settings no force row level security;
delete from app.inbox where kind = 'live';
update app.alert_settings set off = array(select unnest(off) except select unnest(array['live', 'held', 'failed']));
alter table app.inbox force row level security;
alter table app.alert_settings force row level security;
alter table app.alert_settings drop constraint alert_settings_off_check,
  add constraint alert_settings_off_check check (off <@ array['episode', 'premiere', 'reply', 'mention', 'heart']);
alter table app.inbox drop constraint inbox_kind_check, drop constraint inbox_check1,
  add constraint inbox_kind_check check (kind in ('reply', 'mention', 'heart', 'strike', 'decision', 'held', 'failed', 'premiere', 'sign_in')),
  add constraint inbox_check1 check ((kind in ('held', 'failed', 'premiere')) = (episode_id is not null));
