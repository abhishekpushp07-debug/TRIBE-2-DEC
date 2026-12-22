-- Restore the original routine and its own ACL. Never regrant destructive table privileges.
drop function app.make_append_only(regclass);
alter function rollback_0009.make_append_only(regclass) set schema app;
drop schema rollback_0009;
