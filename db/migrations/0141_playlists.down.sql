-- Forced row security would hide the rows from the owner of the tables.
alter table app.data_map no force row level security; alter table app.erase_tasks no force row level security; alter table app.playlist_items no force row level security;
delete from app.erase_tasks where relation = 'list_days';
delete from app.data_map where relation = 'list_days';
update app.data_map set takes = 'title, visibility, created_at' where relation = 'playlists';
delete from app.playlist_items where episode_id is not null;
alter table app.data_map force row level security; alter table app.erase_tasks force row level security; alter table app.playlist_items force row level security;
drop trigger pace_opened on app.playlists;
drop trigger pace_made on app.playlists;
drop function app.pace_lists();
drop table app.list_days;
create or replace function app.guard_lists() returns trigger language plpgsql set search_path = '' as $$
declare v_step constant bigint := 4294967296; v_full boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(case tg_table_name when 'marks' then to_jsonb(new) ->> 'account_id'
    when 'playlists' then to_jsonb(new) ->> 'owner_id' else to_jsonb(new) ->> 'playlist_id' end, 31));
  if tg_table_name = 'marks' then
    select count(*) filter (where target_id <> new.target_id) >= 5000, coalesce(min(position), 0) - v_step into v_full, new.position
      from app.marks where account_id = new.account_id and kind = 'save';
  elsif tg_table_name = 'playlists' then
    v_full := (select count(*) from app.playlists where owner_id = new.owner_id and id <> new.id) >= 200;
  else
    select count(*) filter (where drama_id <> new.drama_id) >= 500, coalesce(max(position), 0) + v_step into v_full, new.position
      from app.playlist_items where playlist_id = new.playlist_id;
  end if;
  if v_full then raise exception 'the list is full' using errcode = 'TR030'; end if;
  return new;
end $$;
alter policy items_add on app.playlist_items
  with check (exists (select from app.playlists p where p.id = playlist_id and p.owner_id = (select app.me()))
    and exists (select from app.dramas d where d.id = drama_id and d.state = 'published' and not d.held));
drop index app.playlist_items_episode_idx;
alter table app.playlist_items
  drop constraint playlist_items_pkey,
  drop column item_id,
  drop column episode_id,
  add primary key (playlist_id, drama_id);
alter table app.playlists drop column revision, drop column description;
