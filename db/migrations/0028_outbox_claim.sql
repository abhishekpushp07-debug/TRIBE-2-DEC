-- The outbox claim reads each topic on its own, in order, so its cost does not grow with what waits: the topic leads the
-- index. The old one, over all topics, could not serve "queued or lease expired" in order either; nothing else read it.
create index outbox_events_topic_idx on app.outbox_events (topic, run_after, id) where state = 'queued';
drop index app.outbox_events_claim_idx;
