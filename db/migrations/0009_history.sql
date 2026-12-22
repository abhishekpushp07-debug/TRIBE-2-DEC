-- P003-A.O · Retain the predecessor by identity for rollback only.
create schema rollback_0009;
revoke all on schema rollback_0009 from public, app_user, app_worker, app_guest, app_staff;
alter function app.make_append_only(regclass) set schema rollback_0009;

create function app.make_append_only(target regclass) returns void
language plpgsql security invoker set search_path = pg_catalog as $history$
begin
  -- A table-level REVOKE also removes column grants held by these grantees.
  execute format(
    'revoke update, delete, truncate on table %s from public, app_user, app_worker, app_guest, app_staff',
    target
  );
end
$history$;
revoke execute on function app.make_append_only(regclass)
  from public, app_user, app_worker, app_guest, app_staff;

select app.make_append_only('app.audit_log');
select app.make_append_only('app.recovery_request_history');
