-- VD-509, VD-510.10 · Public numbers: views beside the others, how long a change has waited, and who moves none of them.
alter table app.count_deltas add column made_at timestamptz not null default now();

-- 'views': up to when the watch records are in the numbers; 'ring': up to when sign-ins are looked at (left-out.ts); 'still': since
-- when the counts stand, while somebody has been woken about it (still.ts).
alter table app.count_passes drop constraint count_passes_name_check, add check (name in ('fold', 'recount', 'views', 'ring', 'still'));
alter policy passes_public on app.count_passes using (name in ('fold', 'views'));
alter policy counts_public on app.target_counts using (metric in ('views', 'likes', 'saves', 'follows', 'shares', 'comments'));
grant delete on app.count_passes to app_worker;

-- The day numbers of the rollup (0019) are the rows behind the views of an episode and of its drama.
create function app.count_views() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_by bigint := coalesce(new.views, 0) - coalesce(old.views, 0);
begin
  if v_by <> 0 then
    insert into app.count_deltas (target_id, metric, delta)
      values (coalesce(new.episode_id, old.episode_id), 'views', v_by), (coalesce(new.drama_id, old.drama_id), 'views', v_by);
  end if;
  return null;
end $$;
revoke all on function app.count_views() from public;
create trigger views_counted after insert or update of views or delete on app.episode_days for each row execute function app.count_views();

-- A drama has as many comments as its episodes together (0032 counted them for the episode alone).
create or replace function app.count_comments() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_by integer := (tg_op <> 'DELETE' and new.state = 'shown')::integer - (tg_op <> 'INSERT' and old.state = 'shown')::integer;
  v_row app.comments := case when tg_op = 'DELETE' then old else new end;
begin
  if v_by <> 0 then
    insert into app.count_deltas (target_id, metric, delta) select x.target, x.metric, v_by
      from (values (v_row.episode_id, 'comments'), (v_row.drama_id, 'comments'), (v_row.parent_id, 'replies')) x(target, metric) where x.target is not null;
  end if;
  return null;
end $$;

-- What the rows said before this: the folder takes it up as a change like any other.
alter table app.count_deltas no force row level security; alter table app.episode_days no force row level security; alter table app.comments no force row level security;
insert into app.count_deltas (target_id, metric, delta)
  select x.target, 'views', sum(d.views) from app.episode_days d cross join lateral (values (d.episode_id), (d.drama_id)) x(target) group by 1 having sum(d.views) > 0
  union all select drama_id, 'comments', count(*) from app.comments where state = 'shown' group by 1;
alter table app.comments force row level security; alter table app.episode_days force row level security; alter table app.count_deltas force row level security;

-- Who moves no public number, and why: 'ring' is many accounts on the same few phones. Nobody is told that he stands here.
create table app.left_out (
  account_id uuid primary key references app.accounts (id) on delete cascade,
  reason     text not null check (reason in ('ring')),
  since      timestamptz not null default now()
);
alter table app.left_out enable row level security; alter table app.left_out force row level security;
create policy left_out_worker on app.left_out for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy left_out_answer on app.left_out for select to owner_migrator using (session_user = 'app_user');
create policy left_out_erase  on app.left_out for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
grant select, insert, delete on app.left_out to app_worker;
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, why) values ('left_out', 'account_id = $1', 0, 'kept out of the public numbers');
alter table app.data_map force row level security;

-- Whether what this caller does moves the numbers. Only the API's login has a caller.
create function app.counts_me() returns boolean language sql stable security definer set search_path = '' as $$
  select session_user <> 'app_user' or not exists (select from app.left_out where account_id = (select app.me())) $$;
revoke all on function app.counts_me() from public;
grant execute on function app.counts_me() to app_user;
-- A mark that does not count has a number of its own, 'likes_left_out' beside 'likes': the folder and the recount need no rule.
alter table app.marks add column counted boolean not null default app.counts_me();
alter table app.marks alter column metric set expression as (kind || case when counted then 's' else 's_left_out' end);
revoke select on app.marks from app_user;
grant select (account_id, target_id, kind, position, alerts, created_at) on app.marks to app_user;
grant update (counted) on app.marks to app_worker;

create index sessions_device_idx on app.sessions (device_hash);
create index sessions_created_idx on app.sessions (created_at);
grant select (device_hash, known_since, created_at) on app.sessions to app_worker;
