-- The sums of what was set aside are lost; no number that a creator sees comes from them. The minutes of each viewer's hours stay in
-- app.watch_viewers (kind 'hour') until their day goes: nothing before this migration reads that kind.
drop function app.list_late(bigint[], integer[]);
drop table app.watch_aside;
