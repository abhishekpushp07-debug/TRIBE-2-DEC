-- VD-512, VD-513 · Playlists by viewers, and the limits of every list. My list itself is the saves in app.marks (0030).
create table app.playlists (
  id         uuid primary key,                                            -- made by the phone, so a repeated save is one list
  owner_id   uuid not null references app.accounts (id) on delete cascade,
  title      text not null check (char_length(title) between 1 and 100),
  visibility text not null default 'private' check (visibility in ('public', 'unlisted', 'private')),
  code       text not null unique default replace(gen_random_uuid()::text, '-', '') check (code ~ '^[0-9a-f]{32}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index playlists_owner_idx on app.playlists (owner_id, created_at desc);
create table app.playlist_items (
  playlist_id uuid not null references app.playlists (id) on delete cascade,
  drama_id    uuid not null references app.dramas (id) on delete cascade,
  position    numeric not null default extract(epoch from clock_timestamp()),  -- a new item goes to the end
  added_at    timestamptz not null default now(),
  primary key (playlist_id, drama_id)
);
create index playlist_items_drama_idx on app.playlist_items (drama_id);

-- 200 lists per account, 5,000 dramas per list. The lock is per account or list, so only its own taps wait for each other.
create function app.guard_lists() returns trigger language plpgsql set search_path = '' as $$
declare v_full boolean;
begin
  if tg_table_name = 'marks' then
    perform pg_advisory_xact_lock(hashtextextended(new.account_id::text, 31));
    v_full := (select count(*) from app.marks where account_id = new.account_id and kind = 'save' and target_id <> new.target_id) >= 5000;
  elsif tg_table_name = 'playlists' then
    perform pg_advisory_xact_lock(hashtextextended(new.owner_id::text, 31));
    v_full := (select count(*) from app.playlists where owner_id = new.owner_id and id <> new.id) >= 200;
  else
    perform pg_advisory_xact_lock(hashtextextended(new.playlist_id::text, 31));
    v_full := (select count(*) from app.playlist_items where playlist_id = new.playlist_id and drama_id <> new.drama_id) >= 5000;
  end if;
  if v_full then raise exception 'the list is full' using errcode = 'TR030'; end if;
  return new;
end $$;
create trigger guard_lists before insert on app.marks for each row when (new.kind = 'save') execute function app.guard_lists();
create trigger guard_lists before insert on app.playlists for each row execute function app.guard_lists();
create trigger guard_lists before insert on app.playlist_items for each row execute function app.guard_lists();

-- The code a reader holds, bound for one transaction: an unlisted list is readable by its code and never found without it.
create function app.list_code() returns text language sql stable parallel safe set search_path = '' as $$
  select nullif(current_setting('try.list_code', true), '') $$;
revoke all on function app.list_code() from public;
grant execute on function app.list_code() to app_user;

alter table app.playlists      enable row level security; alter table app.playlists      force row level security;
alter table app.playlist_items enable row level security; alter table app.playlist_items force row level security;
create policy playlists_owner  on app.playlists for all to app_user using (owner_id = (select app.me())) with check (owner_id = (select app.me()));
create policy playlists_public on app.playlists for select to app_user
  using (visibility = 'public' or (visibility = 'unlisted' and code = (select app.list_code())));
create policy items_read   on app.playlist_items for select to app_user using (exists (select from app.playlists p where p.id = playlist_id));
create policy items_remove on app.playlist_items for delete to app_user
  using (exists (select from app.playlists p where p.id = playlist_id and p.owner_id = (select app.me())));
create policy items_move   on app.playlist_items for update to app_user
  using (exists (select from app.playlists p where p.id = playlist_id and p.owner_id = (select app.me())))
  with check (exists (select from app.playlists p where p.id = playlist_id and p.owner_id = (select app.me())));
create policy items_add    on app.playlist_items for insert to app_user
  with check (exists (select from app.playlists p where p.id = playlist_id and p.owner_id = (select app.me()))
    and exists (select from app.dramas d where d.id = drama_id and d.state = 'published' and not d.held));
create policy playlists_worker on app.playlists      for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy items_worker     on app.playlist_items for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, delete, insert (id, owner_id, title, visibility), update (title, visibility, code, updated_at) on app.playlists to app_user;
grant select, delete, insert (playlist_id, drama_id), update (position) on app.playlist_items to app_user;
grant select on app.playlists, app.playlist_items to app_worker;
