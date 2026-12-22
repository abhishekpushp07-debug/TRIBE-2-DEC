lock table app.outbox_events in access exclusive mode;
create index outbox_events_state_idx on app.outbox_events (state);
drop index app.outbox_events_retry_idx;
drop index app.outbox_events_dead_idx;
alter table app.outbox_events reset (autovacuum_vacuum_scale_factor, autovacuum_analyze_scale_factor);
drop policy outbox_sweep on app.outbox_events;
revoke delete on app.outbox_events from app_worker;
drop index app.outbox_events_finished_idx;
