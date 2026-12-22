drop function app.dramas_of(uuid[]), app.next_out(uuid[], integer[]), app.kinds_of(uuid[]);
drop trigger name_search on app.searches;
drop function app.name_search();
alter table app.searches drop column drama_id;
create view app.taste_signals with (security_invoker = true) as
  select null::uuid as account_id, null::text as kind, null::uuid as drama_id, null::uuid as channel_id, null::timestamptz as made_at where false;
drop view app.viewer_places;
create view app.viewer_places with (security_invoker = true) as
  select w.viewer_id, w.episode_id, w.position_ms, w.finished, w.seq from app.watch_state w
  where not exists (select from app.watch_spans s where s.viewer_id = w.viewer_id and w.seq >= s.from_ms and w.seq < s.until_ms
    and (s.episodes is null or w.episode_id = any (s.episodes)));
grant select on app.viewer_places, app.taste_signals to app_user;
drop index app.watch_state_newest_idx;
alter table app.watch_state drop column day;
create or replace function app.history_allowed() returns boolean language sql stable set search_path = '' as $$ select false $$;
