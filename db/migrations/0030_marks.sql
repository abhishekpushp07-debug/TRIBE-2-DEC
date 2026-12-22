-- VD-508 to VD-511 · Likes, saves and follows, and counts without a hot row. There is no dislike.
-- One row per account, target and kind; the natural key makes every tap repeatable.
-- target_id has no foreign key on purpose: that check locks the one row of a popular drama for every like. A released
-- drama is never deleted (dramas_keep, 0017), and marks_add refuses a target the caller cannot see.
create table app.marks (
  account_id uuid not null references app.accounts (id) on delete cascade,
  target_id  uuid not null,                                               -- a drama; for a follow also a channel, for a like also an episode or a comment
  kind       text not null check (kind in ('like', 'save', 'follow')),
  position   bigint,                                                      -- a save only: its place in my list (0031)
  alerts     text check (alerts in ('all', 'some', 'none')),              -- a follow only: the bell
  created_at timestamptz not null default now(),
  metric     text generated always as (kind || 's') stored,                 -- the name of its count: likes, saves, follows
  primary key (account_id, target_id, kind),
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

create function app.count_marks() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into app.count_deltas select target_id, metric, count(*) from added group by 1, 2;
  elsif tg_op = 'DELETE' then
    insert into app.count_deltas select target_id, metric, -count(*) from gone group by 1, 2;
  else
    insert into app.count_deltas select target_id, metric, sum(d)
      from (select target_id, metric, 1 d from added union all select target_id, metric, -1 from gone) x
      group by 1, 2 having sum(d) <> 0;
  end if;
  return null;
end $$;
revoke all on function app.count_marks() from public;
create trigger marks_added after insert on app.marks referencing new table as added for each statement execute function app.count_marks();
create trigger marks_gone after delete on app.marks referencing old table as gone for each statement execute function app.count_marks();
create trigger marks_moved after update on app.marks referencing old table as gone new table as added for each statement execute function app.count_marks();

-- 60 changes of likes a minute for one account, counted here because the API runs in several processes. One row per account,
-- so only its own taps meet; a crash may forget the minute, so it is not logged. The triggers run after the mark itself is
-- locked, in both directions, so a like and an unlike never wait for each other in a circle.
create unlogged table app.paces (
  account_id uuid primary key references app.accounts (id) on delete cascade,
  minute     timestamptz not null,
  n          integer not null
);
create function app.pace_likes() returns trigger language plpgsql set search_path = '' as $$
declare v_n integer;
begin
  if session_user = 'app_user' then
    insert into app.paces as p (account_id, minute, n) values (coalesce(new.account_id, old.account_id), date_trunc('minute', now()), 1)
      on conflict (account_id) do update set n = case when p.minute = excluded.minute then p.n + 1 else 1 end, minute = excluded.minute returning n into v_n;
    if v_n > 60 then raise exception 'too many likes' using errcode = 'TR033'; end if;
  end if;
  return null;
end $$;
create trigger pace_likes after insert on app.marks for each row when (new.kind = 'like') execute function app.pace_likes();
create trigger pace_unlikes after delete on app.marks for each row when (old.kind = 'like') execute function app.pace_likes();

alter table app.paces         enable row level security; alter table app.paces         force row level security;
alter table app.marks         enable row level security; alter table app.marks         force row level security;
alter table app.count_deltas  enable row level security; alter table app.count_deltas  force row level security;
alter table app.target_counts enable row level security; alter table app.target_counts force row level security;
alter table app.count_passes  enable row level security; alter table app.count_passes  force row level security;
create policy marks_read   on app.marks for select to app_user using (account_id = (select app.me()));
create policy marks_change on app.marks for update to app_user using (account_id = (select app.me())) with check (account_id = (select app.me()));
create policy marks_remove on app.marks for delete to app_user using (account_id = (select app.me()));
create policy marks_add    on app.marks for insert to app_user with check (account_id = (select app.me()) and (
  exists (select from app.dramas d where d.id = target_id and d.state = 'published' and not d.held)
  or (kind = 'like' and exists (select from app.episodes e join app.dramas d on d.id = e.drama_id
    where e.id = target_id and e.state = 'published' and not e.held and d.state = 'published' and not d.held))
  or (kind = 'follow' and exists (select from app.channels c where c.id = target_id and c.state = 'active'))));
create policy paces_own     on app.paces for all to app_user using (account_id = (select app.me())) with check (account_id = (select app.me()));
create policy paces_worker  on app.paces for select to app_worker using ((select app.worker_id()) is not null);
create policy counts_public on app.target_counts for select to app_user using (metric in ('likes', 'saves', 'follows', 'shares', 'comments'));
create policy passes_public on app.count_passes for select to app_user using (name = 'fold');
-- Only the trigger functions write deltas: no login has the right.
create policy deltas_trigger on app.count_deltas for insert to owner_migrator with check (pg_trigger_depth() > 0);
create policy marks_worker  on app.marks         for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy deltas_worker on app.count_deltas  for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy counts_worker on app.target_counts for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy passes_worker on app.count_passes  for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, delete, insert (account_id, target_id, kind, position, alerts), update (position, alerts) on app.marks to app_user;
grant select, insert, update on app.paces to app_user;
grant select on app.target_counts, app.count_passes to app_user;
grant select on app.marks to app_worker;
grant select, update, delete on app.count_deltas to app_worker;            -- update: for update skip locked asks for it
grant select, insert, update on app.target_counts, app.count_passes to app_worker;
