-- Finished events leave the outbox a week after they ended; the index finds the oldest without reading the rest. The worker's
-- login may delete those and no other row, whatever its code asks: waiting, running and dead events stay.
create index outbox_events_finished_idx on app.outbox_events (done_at) where state in ('done', 'skipped_stale');
grant delete on app.outbox_events to app_worker;
create policy outbox_sweep on app.outbox_events as restrictive for delete to app_worker
  using (state in ('done', 'skipped_stale') and done_at < now() - interval '7 days');
-- Each event leaves three dead row versions. The default waits until a fifth of the table is dead: more than a day of them.
alter table app.outbox_events set (autovacuum_vacuum_scale_factor = 0.02, autovacuum_analyze_scale_factor = 0.02);
