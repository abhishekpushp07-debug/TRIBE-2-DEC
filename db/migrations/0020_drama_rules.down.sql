alter table app.media_assets drop constraint media_assets_drama_id_fkey,
  add constraint media_assets_drama_id_fkey foreign key (drama_id) references app.dramas (id);
alter table app.episodes drop constraint episodes_drama_id_fkey,
  add constraint episodes_drama_id_fkey foreign key (drama_id) references app.dramas (id);
drop trigger raise_revision on app.episodes;
drop trigger raise_revision on app.dramas;
drop function app.raise_revision();
drop trigger guard_move on app.episodes;
drop trigger guard_move on app.dramas;
drop function app.guard_move();
revoke update (release_at) on app.dramas from app_user;
drop index app.dramas_release_idx;
alter table app.dramas
  drop constraint dramas_details_check,
  drop constraint dramas_schedule_check,
  drop constraint dramas_release_check,
  add constraint dramas_check check (state <> 'published' or (rating is not null and ai_made is not null and cardinality(genres) > 0 and published_at is not null)),
  drop constraint dramas_state_check,
  add constraint dramas_state_check check (state in ('draft', 'published', 'hidden', 'removed'));
drop trigger suspend_dramas on app.channels;
drop function app.suspend_dramas();
drop trigger hold_drama on app.dramas;
drop function app.hold_drama();
alter table app.dramas drop column restricted, drop column suspended, drop column release_at;
alter table app.handles drop constraint handles_reserved;
