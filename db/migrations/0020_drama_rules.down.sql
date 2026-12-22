drop trigger make_share_code on app.episodes;
drop trigger make_share_code on app.dramas;
drop function app.make_share_code();
drop table app.share_codes;
drop function app.share_code();
create or replace function app.episode_access(p_episode uuid) returns text language sql stable set search_path = '' as $$
  select case
    when e.number <= d.free_episodes then 'free'
    when e.owner_id = (select app.me()) then 'granted'
    when exists (select from app.grants g where g.account_id = (select app.me()) and g.drama_id = d.id
      and (g.episode_id is null or g.episode_id = e.id) and g.revoked_at is null and (g.valid_until is null or g.valid_until > now())) then 'granted'
    else 'locked' end
  from app.episodes e join app.dramas d on d.id = e.drama_id
  where e.id = p_episode and e.state = 'published' and not e.held and d.state = 'published' and not d.held
$$;
drop function app.drama_access(uuid, uuid);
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
