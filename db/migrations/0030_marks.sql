-- VD-508 to VD-511 · Likes, dislikes, saves and follows, and counts without a hot row.
-- One row per account, target and kind; the natural key makes every tap repeatable.
-- target_id has no foreign key on purpose: that check locks the one row of a popular drama for every like. A released
-- drama is never deleted (dramas_keep, 0017), and marks_add refuses a target the caller cannot see.
create table app.marks (
  account_id uuid not null references app.accounts (id) on delete cascade,
  target_id  uuid not null,                                               -- a drama; for a follow also a channel
  kind       text not null check (kind in ('opinion', 'save', 'follow')),
  liked      boolean,                                                     -- an opinion only; false is a dislike
  position   numeric,                                                     -- a save only: its place in my list, exact, so a middle always exists
  alerts     text check (alerts in ('all', 'some', 'none')),              -- a follow only: the bell
  created_at timestamptz not null default now(),
  metric     text generated always as (case kind when 'save' then 'saves' when 'follow' then 'follows' else case when liked then 'likes' end end) stored,
  primary key (account_id, target_id, kind),
  check ((kind = 'opinion') = (liked is not null)),
  check ((kind = 'save') = (position is not null)),
  check ((kind = 'follow') = (alerts is not null))
);
-- One index for the recount and for reading the followers of a drama in pages.
create index marks_target_idx on app.marks (target_id, metric, account_id);
create index marks_list_idx on app.marks (account_id) where kind = 'save';

-- Every change appends a row here; the worker folds them into target_counts. No key and no index: this is the hot path.
create table app.count_deltas (
  target_id uuid not null,
  metric    text not null,
  delta     bigint not null
) with (autovacuum_vacuum_scale_factor = 0, autovacuum_vacuum_threshold = 20000);
create table app.target_counts (
  target_id uuid not null,
  metric    text not null check (metric ~ '^[a-z][a-z0-9_]{1,30}$'),
  n         bigint not null default 0,
  primary key (target_id, metric)
);
-- When the folder last emptied the deltas: the time every public count states.
create table app.count_passes (
  name      text primary key check (name in ('fold', 'recount')),
  passed_at timestamptz not null
);

-- A dislike has no metric, so no number of it exists anywhere.
create function app.count_marks() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into app.count_deltas select target_id, metric, count(*) from added where metric is not null group by 1, 2;
  elsif tg_op = 'DELETE' then
    insert into app.count_deltas select target_id, metric, -count(*) from gone where metric is not null group by 1, 2;
  else
    insert into app.count_deltas select target_id, metric, sum(d)
      from (select target_id, metric, 1 d from added union all select target_id, metric, -1 from gone) x
      where metric is not null group by 1, 2 having sum(d) <> 0;
  end if;
  return null;
end $$;
revoke all on function app.count_marks() from public;
create trigger marks_added after insert on app.marks referencing new table as added for each statement execute function app.count_marks();
create trigger marks_gone after delete on app.marks referencing old table as gone for each statement execute function app.count_marks();
create trigger marks_moved after update on app.marks referencing old table as gone new table as added for each statement execute function app.count_marks();

alter table app.marks         enable row level security; alter table app.marks         force row level security;
alter table app.count_deltas  enable row level security; alter table app.count_deltas  force row level security;
alter table app.target_counts enable row level security; alter table app.target_counts force row level security;
alter table app.count_passes  enable row level security; alter table app.count_passes  force row level security;
create policy marks_read   on app.marks for select to app_user using (account_id = (select app.me()));
create policy marks_change on app.marks for update to app_user using (account_id = (select app.me())) with check (account_id = (select app.me()));
create policy marks_remove on app.marks for delete to app_user using (account_id = (select app.me()));
create policy marks_add    on app.marks for insert to app_user with check (account_id = (select app.me()) and (
  exists (select from app.dramas d where d.id = target_id and d.state = 'published' and not d.held)
  or (kind = 'follow' and exists (select from app.channels c where c.id = target_id and c.state = 'active'))));
create policy counts_public on app.target_counts for select to app_user using (metric in ('likes', 'saves', 'follows', 'shares', 'comments'));
create policy passes_public on app.count_passes for select to app_user using (name = 'fold');
-- Only the trigger functions write deltas: no login has the right.
create policy deltas_trigger on app.count_deltas for insert to owner_migrator with check (pg_trigger_depth() > 0);
create policy marks_worker  on app.marks         for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy deltas_worker on app.count_deltas  for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy counts_worker on app.target_counts for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy passes_worker on app.count_passes  for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, delete, insert (account_id, target_id, kind, liked, position, alerts), update (liked, position, alerts) on app.marks to app_user;
grant select on app.target_counts, app.count_passes to app_user;
grant select on app.marks to app_worker;
grant select, update, delete on app.count_deltas to app_worker;            -- update: for update skip locked asks for it
grant select, insert, update on app.target_counts, app.count_passes to app_worker;
