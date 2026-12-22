-- Whoever was left out counts again: the counts are repaired by the next recount. The numbers of views, and of the comments of a
-- drama, go: nothing would keep them right.
revoke select (device_hash, known_since, created_at) on app.sessions from app_worker;
drop index app.sessions_created_idx, app.sessions_device_idx;
revoke update (counted) on app.marks from app_worker;
grant select on app.marks to app_user;
alter table app.marks alter column metric set expression as (kind || 's');
alter table app.marks drop column counted;
drop function app.counts_me();
alter table app.data_map no force row level security;
delete from app.data_map where relation = 'left_out';
alter table app.data_map force row level security;
drop table app.left_out;
create or replace function app.count_comments() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_by integer := (tg_op <> 'DELETE' and new.state = 'shown')::integer - (tg_op <> 'INSERT' and old.state = 'shown')::integer;
  v_episode uuid := case when tg_op = 'DELETE' then old.episode_id else new.episode_id end;
  v_parent uuid := case when tg_op = 'DELETE' then old.parent_id else new.parent_id end;
begin
  if v_by <> 0 then
    insert into app.count_deltas values (v_episode, 'comments', v_by);
    if v_parent is not null then insert into app.count_deltas values (v_parent, 'replies', v_by); end if;
  end if;
  return null;
end $$;
drop trigger views_counted on app.episode_days;
drop function app.count_views();
revoke delete on app.count_passes from app_worker;
alter policy counts_public on app.target_counts using (metric in ('likes', 'saves', 'follows', 'shares', 'comments'));
alter policy passes_public on app.count_passes using (name = 'fold');
alter table app.count_deltas no force row level security; alter table app.target_counts no force row level security;
alter table app.count_passes no force row level security; alter table app.dramas no force row level security;
delete from app.count_deltas where metric = 'views' or metric like '%left_out' or metric = 'comments' and target_id in (select id from app.dramas);
delete from app.target_counts where metric = 'views' or metric like '%left_out' or metric = 'comments' and target_id in (select id from app.dramas);
delete from app.count_passes where name not in ('fold', 'recount');
alter table app.dramas force row level security; alter table app.count_passes force row level security;
alter table app.target_counts force row level security; alter table app.count_deltas force row level security;
alter table app.count_passes drop constraint count_passes_name_check, add check (name in ('fold', 'recount'));
alter table app.count_deltas drop column made_at;
