-- The strongest lock comes first: taken after the weaker one of an index build it deadlocks with a worker's job in hand. Nobody
-- reads or writes the outbox until the build is done: milliseconds before launch, seconds with millions of rows in it.
lock table app.outbox_events in access exclusive mode;
-- The outbox claim reads each topic on its own, in order, so its cost does not grow with what waits: the topic leads the
-- index. The old one, over all topics, could not serve "queued or lease expired" in order either; nothing else read it.
create index outbox_events_topic_idx on app.outbox_events (topic, run_after, id) where state = 'queued';
drop index app.outbox_events_claim_idx;
