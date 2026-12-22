alter table app.data_map no force row level security;
update app.data_map set sets = null, why = 'access to episodes' where relation = 'grants';
update app.data_map set days = 0, why = 'the history of access' where relation = 'grant_events';
alter table app.data_map force row level security;
drop trigger log_shelf on app.pick_shelves;
drop function app.log_shelf();
create or replace function app.edits_picks() returns boolean language sql stable set search_path = '' as $$ select false $$;
delete from app.staff_roles where role = 'editor';
alter table app.staff_roles drop constraint staff_roles_role_check,
  add constraint staff_roles_role_check check (role in ('reviewer', 'senior', 'child_safety', 'admin'));
create or replace function app.history_allowed() returns boolean language sql stable set search_path = '' as $$ select false $$;
create or replace view app.taste_signals with (security_invoker = true) as
  select null::uuid as account_id, null::text as kind, null::uuid as drama_id, null::uuid as channel_id, null::timestamptz as made_at where false;
drop function app.titles_typed();
drop index app.marks_made_idx;
create or replace view app.viewer_marks with (security_invoker = true) as
  select account_id as viewer_id, target_id as drama_id, 'hide'::text as kind, created_at as made_at from app.hides
  where kind = 'drama' and reason is distinct from 'seen';
