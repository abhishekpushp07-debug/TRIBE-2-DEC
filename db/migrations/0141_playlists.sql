-- VD-513 · Playlists: a description, single episodes beside whole dramas, a revision for two phones that reorder at once, and
-- 20 new public lists a day.
alter table app.playlists
  add column description text not null default '' check (char_length(description) <= 1000),
  add column revision    integer not null default 1;                      -- grows with every change of the items
grant insert (description), update (description, revision) on app.playlists to app_user;
alter table app.playlist_items
  add column episode_id uuid references app.episodes (id) on delete cascade,                    -- null: the whole drama
  add column item_id    uuid not null generated always as (coalesce(episode_id, drama_id)) stored,
  drop constraint playlist_items_pkey,
  add primary key (playlist_id, item_id);
create index playlist_items_episode_idx on app.playlist_items (episode_id);
grant insert (episode_id) on app.playlist_items to app_user;
alter policy items_add on app.playlist_items
  with check (exists (select from app.playlists p where p.id = playlist_id and p.owner_id = (select app.me()))
    and exists (select from app.dramas d where d.id = drama_id and d.state = 'published' and not d.held)
    and (episode_id is null or exists (select from app.episodes e where e.id = playlist_items.episode_id and e.drama_id = playlist_items.drama_id
      and e.state = 'published' and not e.held)));

-- 200 lists per account and 500 items in a playlist, as in 0031; my list has its own guard since 0140.
create or replace function app.guard_lists() returns trigger language plpgsql set search_path = '' as $$
declare v_full boolean;
begin
  if tg_table_name = 'playlists' then
    perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text, 31));
    v_full := (select count(*) from app.playlists where owner_id = new.owner_id and id <> new.id) >= 200;
  else
    perform pg_advisory_xact_lock(hashtextextended(new.playlist_id::text, 31));
    select count(*) filter (where item_id <> coalesce(new.episode_id, new.drama_id)) >= 500, coalesce(max(position), 0) + 4294967296 into v_full, new.position
      from app.playlist_items where playlist_id = new.playlist_id;
  end if;
  if v_full then raise exception 'the list is full' using errcode = 'TR030'; end if;
  return new;
end $$;

-- The lists a person made public today, by the day in India. A list that was deleted or closed again still counts.
create table app.list_days (
  account_id uuid primary key references app.accounts (id) on delete cascade,
  day        date not null,
  n          integer not null
);
create function app.pace_lists() returns trigger language plpgsql set search_path = '' as $$
declare v_n integer;
begin
  insert into app.list_days as d (account_id, day, n) values (new.owner_id, (now() at time zone 'Asia/Kolkata')::date, 1)
    on conflict (account_id) do update set n = case when d.day = excluded.day then d.n + 1 else 1 end, day = excluded.day returning n into v_n;
  if v_n > 20 then raise exception 'too many public lists today' using errcode = 'TR036'; end if;
  return null;
end $$;
create trigger pace_made   after insert on app.playlists for each row when (new.visibility = 'public') execute function app.pace_lists();
create trigger pace_opened after update on app.playlists for each row when (new.visibility = 'public' and old.visibility <> 'public') execute function app.pace_lists();
alter table app.list_days enable row level security; alter table app.list_days force row level security;
create policy list_days_own    on app.list_days for all to app_user using (account_id = (select app.me())) with check (account_id = (select app.me()));
create policy list_days_worker on app.list_days for select to app_worker using ((select app.worker_id()) is not null);
create policy list_days_erase  on app.list_days for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
grant select, insert, update on app.list_days to app_user;

alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, why) values ('list_days', 'account_id = $1', 0, 'the public lists of one day');
update app.data_map set takes = 'title, description, visibility, created_at' where relation = 'playlists';
alter table app.data_map force row level security;
