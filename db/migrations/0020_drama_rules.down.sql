alter table app.media_assets drop constraint media_assets_drama_id_fkey,
  add constraint media_assets_drama_id_fkey foreign key (drama_id) references app.dramas (id);
alter table app.episodes drop constraint episodes_drama_id_fkey,
  add constraint episodes_drama_id_fkey foreign key (drama_id) references app.dramas (id);
drop trigger raise_revision on app.episodes;
drop trigger raise_revision on app.dramas;
drop function app.raise_revision();
drop trigger lift_rating on app.episodes;
drop function app.lift_rating();
drop trigger guard_details on app.dramas;
drop function app.guard_details();
drop function app.rating_rank(text);
create or replace function app.guard_episode() returns trigger language plpgsql set search_path = '' as $$
declare v_free integer;
begin
  if old.published_at is not null and (new.number, new.drama_id, new.published_at) is distinct from (old.number, old.drama_id, old.published_at) then
    raise exception 'a released episode keeps its number' using errcode = 'TR001';
  end if;
  if old.state = 'removed' and new.state <> 'removed' and session_user = 'app_user' then
    raise exception 'removed by the platform' using errcode = 'TR002';
  end if;
  if new.state = 'published' and old.state <> 'published' then
    select free_episodes into strict v_free from app.dramas where id = new.drama_id for share;
    -- Free episodes that once went out count even when one is hidden later: hiding never moves the wall.
    if new.number > v_free and 5 > (select count(*) from app.episodes where drama_id = new.drama_id and number <= 5 and published_at is not null) then
      raise exception 'release episodes 1 to 5 first' using errcode = 'TR003';
    end if;
  end if;
  return new;
end $$;
drop trigger guard_release on app.dramas;
drop function app.guard_release();
drop policy departures_five on app.departures;
drop policy episodes_five on app.episodes;
drop function app.five_missing(uuid);
drop policy handles_away on app.handles;
drop trigger episode_away on app.episodes;
drop trigger drama_away on app.dramas;
drop trigger channel_away on app.channels;
drop function app.episode_away();
drop function app.drama_away();
drop function app.channel_away();
drop function app.write_departure(app.departures);
drop policy episodes_pages on app.episodes;
drop policy dramas_pages on app.dramas;
drop policy channels_pages on app.channels;
drop table app.departures;
alter table app.episodes drop column by_law;
alter table app.dramas drop column by_law;
drop trigger keep_removed on app.episodes;
drop trigger keep_removed on app.dramas;
drop function app.keep_removed();
drop trigger guard_move on app.episodes;
drop trigger guard_move on app.dramas;
drop function app.guard_move();
revoke update (release_at) on app.dramas from app_user;
drop index app.dramas_release_idx;
-- 0017 knows no scheduled drama: one goes back to its creator as a draft.
alter table app.dramas no force row level security;
update app.dramas set state = 'draft' where state = 'scheduled';
alter table app.dramas force row level security,
  drop constraint dramas_details_check,
  drop constraint dramas_schedule_check,
  drop constraint dramas_release_check,
  add constraint dramas_check check (state <> 'published' or (rating is not null and ai_made is not null and cardinality(genres) > 0 and published_at is not null)),
  drop constraint dramas_state_check,
  add constraint dramas_state_check check (state in ('draft', 'published', 'hidden', 'removed'));
drop policy episodes_active_end on app.episodes;
drop policy episodes_active_edit on app.episodes;
drop policy episodes_active_add on app.episodes;
drop policy dramas_active on app.dramas;
drop policy handles_active_edit on app.handles;
drop policy handles_active_add on app.handles;
drop policy channels_active on app.channels;
drop trigger suspend_dramas on app.channels;
drop function app.suspend_dramas();
drop trigger hold_drama on app.dramas;
drop function app.hold_drama();
alter table app.dramas no force row level security;
update app.dramas set held = restricted where held <> restricted; -- a suspension is not the platform's hold
alter table app.dramas drop column restricted, drop column suspended, drop column release_at, drop constraint dramas_descriptors_check;
update app.dramas set descriptors = array_remove(array_remove(array_replace(descriptors, 'horror', 'fear'), 'nudity'), 'sex')
  where descriptors && array['horror', 'nudity', 'sex'];
alter table app.dramas force row level security,
  add constraint dramas_descriptors_check check (descriptors <@ array['violence', 'language', 'fear', 'substance', 'themes']);
alter table app.episodes drop column synopsis, drop column rating, drop column descriptors;
alter table app.dramas drop constraint dramas_next_drama_id_fkey, drop constraint dramas_next_check, drop constraint dramas_id_owner_id_key,
  drop column planned_episodes, drop column listed, drop column next_drama_id, drop column rating_floor;
alter table app.handles drop constraint handles_look_excl, drop column look, drop constraint handles_reserved;
drop function app.handle_reserved(text);
drop function app.handle_shape(text);
drop function app.handle_look(text);
drop extension btree_gist;
drop function app.edits_drama(uuid);
drop function app.edits_channel(uuid);
