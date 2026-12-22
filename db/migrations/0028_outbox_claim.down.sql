lock table app.outbox_events in access exclusive mode;
create index outbox_events_claim_idx on app.outbox_events (run_after, id) where state = 'queued';
drop index app.outbox_events_topic_idx;
