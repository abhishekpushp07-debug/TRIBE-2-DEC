drop policy departures_lists on app.departures;
create or replace function app.gone_reason(p_drama uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when state = 'removed' then 'rules' when held then 'unavailable' when state <> 'published' then 'withdrawn' end
    from app.dramas where id = p_drama and published_at is not null $$;
drop trigger guard_saves on app.marks;
drop function app.guard_saves();
create trigger guard_lists before insert on app.marks for each row when (new.kind = 'save') execute function app.guard_lists();
-- Forced row security would hide the rows from the owner of the table.
alter table app.marks no force row level security;
delete from app.marks where kind = 'cleared';
alter table app.marks force row level security;
revoke delete on app.marks from app_worker;
revoke update (kind) on app.marks from app_user;
drop index app.marks_cleared_idx, app.marks_list_idx;
create index marks_list_idx on app.marks (account_id) where kind = 'save';
alter table app.marks
  drop constraint marks_cleared_check,
  drop constraint marks_check,
  drop constraint marks_kind_check,
  drop column cleared_at,
  drop column opened_at,
  add constraint marks_kind_check check (kind in ('like', 'save', 'follow')),
  add constraint marks_check check ((kind = 'save') = (position is not null));
