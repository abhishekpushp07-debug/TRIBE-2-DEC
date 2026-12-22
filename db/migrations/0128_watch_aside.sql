-- VD-501.07, VD-502.05 · What the watch numbers leave out or take late: one line for each India day of arrival and reason, only sums,
-- no person and no episode. Every line is written in the commit that settles its records.
create table app.watch_aside (
  day        date not null,
  shard      smallint not null check (shard between 0 and 7),             -- of the writer: writers do not wait for each other
  reason     text not null check (reason in (
    'unknown',                                                            -- no such episode, or it is not released: nothing counts
    'over_hour',                                                          -- its viewer had sixty minutes of that clock hour: the play counts, this time does not
    'late',                                                               -- came when the raw rows of its day were gone (3 days): counts, but only once
    'too_late')),                                                         -- more than 7 days old: it moves the place only
  records    bigint not null,
  watched_ms bigint not null,
  primary key (day, shard, reason)
);
alter table app.watch_aside enable row level security; alter table app.watch_aside force row level security;
create policy aside_worker on app.watch_aside for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy api_batch    on app.watch_aside for all to owner_migrator using (session_user = 'app_user') with check (session_user = 'app_user');
grant select, insert, update on app.watch_aside to app_worker;

-- The batch write calls this beside app.beacons() (0019), which keeps no raw row of a record older than 7 days.
create function app.list_late(p_ms bigint[], p_watched integer[]) returns void language sql security definer set search_path = '' as $$
  insert into app.watch_aside as a (day, shard, reason, records, watched_ms)
    select app.india_day((extract(epoch from now()) * 1000)::bigint), pg_backend_pid() % 8, 'too_late', count(*), sum(watched)
      from unnest(p_ms, p_watched) x(ms, watched) where ms <= (extract(epoch from now()) * 1000)::bigint - 604800000 having count(*) > 0
    on conflict (day, shard, reason) do update set records = a.records + excluded.records, watched_ms = a.watched_ms + excluded.watched_ms $$;
revoke all on function app.list_late(bigint[], integer[]) from public;
grant execute on function app.list_late(bigint[], integer[]) to app_user;
