drop policy episodes_clock on app.episodes;
drop function app.next_release(uuid);
drop policy share_codes_away on app.share_codes;
drop trigger make_share_code on app.episodes;
drop trigger make_share_code on app.dramas;
drop function app.make_share_code();
drop table app.share_codes;
drop function app.share_code();
drop trigger page_channel on app.handles;
drop trigger page_channel on app.channels;
drop function app.page_channel();
drop trigger page_media on app.media_assets;
drop function app.page_media();
drop trigger page_episode on app.episodes;
drop function app.page_episode();
drop trigger page_drama on app.dramas;
drop function app.page_drama();
drop index app.outbox_events_pages_idx;
revoke select (topic, subject_id, created_at) on app.outbox_events from app_user;
drop policy outbox_pages_heard on app.outbox_events;
drop policy outbox_pages_once on app.outbox_events;
drop policy outbox_pages_write on app.outbox_events;
drop function app.page_changed(uuid, text, uuid);
drop trigger write_grant_event on app.grants;
drop table app.grant_events;
drop function app.write_grant_event();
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
-- Grants of closed accounts cannot come back under the old rule.
alter table app.grants no force row level security;
delete from app.grants where account_id is null;
alter table app.grants force row level security, drop constraint grants_account_id_fkey, alter column account_id set not null,
  add constraint grants_account_id_fkey foreign key (account_id) references app.accounts (id) on delete cascade,
  drop column valid_from, drop column plan_version, drop column why;
alter table app.media_assets drop constraint media_assets_drama_id_fkey,
  add constraint media_assets_drama_id_fkey foreign key (drama_id) references app.dramas (id);
alter table app.episodes drop constraint episodes_drama_id_fkey,
  add constraint episodes_drama_id_fkey foreign key (drama_id) references app.dramas (id);
drop table app.season_trailers;
