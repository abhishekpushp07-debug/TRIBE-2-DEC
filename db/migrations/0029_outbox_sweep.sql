-- The strongest lock first, as in 0028.
lock table app.outbox_events in access exclusive mode;
-- Finished events leave the outbox a week after they ended; the index finds the oldest without reading the rest. The worker's
-- login may delete those alone, so a delete that forgets its condition removes no waiting, running, dead or recent event.
create index outbox_events_finished_idx on app.outbox_events (done_at) where state in ('done', 'skipped_stale');
grant delete on app.outbox_events to app_worker;
create policy outbox_sweep on app.outbox_events as restrictive for delete to app_worker
  using (state in ('done', 'skipped_stale') and done_at < now() - interval '7 days');
-- Each event leaves three dead row versions. The default waits until a fifth of the table is dead: more than a day of them.
alter table app.outbox_events set (autovacuum_vacuum_scale_factor = 0.02, autovacuum_analyze_scale_factor = 0.02);
-- The metrics read these two and the topic index, never the finished rows. The index over every state served only them.
create index outbox_events_dead_idx on app.outbox_events (run_after) where state = 'dead';
create index outbox_events_retry_idx on app.outbox_events (run_after) where state = 'queued' and attempts > 0;
drop index app.outbox_events_state_idx;
