-- VD-512 · My List: what one call takes out of it can come back, and a listed drama remembers when it was last opened.
-- A save that leaves with others turns into "cleared" for a while: no list shows it, but it keeps its place and its date, so
-- Undo only turns it back. A drama has one row of the two at the most. The sweep takes what nobody brought back (worker).
alter table app.marks
  add column opened_at  timestamptz,                                      -- a save only: what came out before is no news
  add column cleared_at timestamptz,
  drop constraint marks_kind_check,
  drop constraint marks_check,
  add constraint marks_kind_check check (kind in ('like', 'save', 'follow', 'cleared')),
  add constraint marks_check check ((kind in ('save', 'cleared')) = (position is not null)),
  add constraint marks_cleared_check check ((kind = 'cleared') = (cleared_at is not null));
drop index app.marks_list_idx;
create index marks_list_idx on app.marks (account_id) where kind in ('save', 'cleared');
create index marks_cleared_idx on app.marks (cleared_at) where kind = 'cleared';
grant update (kind, opened_at, cleared_at) on app.marks to app_user;
grant delete on app.marks to app_worker;

-- 5,000 dramas in my list (0031). A new save goes on top, above the places that an Undo may ask back.
create function app.guard_saves() returns trigger language plpgsql set search_path = '' as $$
declare v_full boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(new.account_id::text, 31));
  delete from app.marks where account_id = new.account_id and target_id = new.target_id and kind = 'cleared';
  select count(*) filter (where kind = 'save' and target_id <> new.target_id) >= 5000, coalesce(min(position), 0) - 4294967296 into v_full, new.position
    from app.marks where account_id = new.account_id and kind in ('save', 'cleared');
  if v_full then raise exception 'the list is full' using errcode = 'TR030'; end if;
  return new;
end $$;
drop trigger guard_lists on app.marks;
create trigger guard_saves before insert on app.marks for each row when (new.kind = 'save') execute function app.guard_saves();

-- VD-512.08: why a drama or an episode is away, in the one word its own page gives (0020), for every list.
create or replace function app.gone_reason(p_drama uuid) returns text language sql stable security definer set search_path = '' as $$
  select reason from app.departures where id = p_drama $$;
create policy departures_lists on app.departures for select to owner_migrator using (session_user = 'app_user');
