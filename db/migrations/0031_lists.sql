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
  position    bigint not null,
  added_at    timestamptz not null default now(),
  primary key (playlist_id, drama_id)
);
create index playlist_items_drama_idx on app.playlist_items (drama_id);

-- 200 lists per account, 5,000 dramas in my list, 500 in a playlist. The lock is per account or list, so only its own taps
-- wait for each other. Places stand 2^32 apart: a new save goes on top, a new item to the end, and a move takes the middle;
-- when a gap is used up, the API numbers that list anew (lists.ts).
create function app.guard_lists() returns trigger language plpgsql set search_path = '' as $$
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
create trigger guard_lists before insert on app.marks for each row when (new.kind = 'save') execute function app.guard_lists();
create trigger guard_lists before insert on app.playlists for each row execute function app.guard_lists();
create trigger guard_lists before insert on app.playlist_items for each row execute function app.guard_lists();

-- VD-512: why a drama that was once public is gone, as one fixed code; null while it is there and for one never released.
create function app.gone_reason(p_drama uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when state = 'removed' then 'rules' when held then 'unavailable' when state <> 'published' then 'withdrawn' end
    from app.dramas where id = p_drama and published_at is not null $$;
revoke all on function app.gone_reason(uuid) from public;
grant execute on function app.gone_reason(uuid) to app_user;
create policy dramas_gone on app.dramas for select to owner_migrator using (session_user = 'app_user');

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
