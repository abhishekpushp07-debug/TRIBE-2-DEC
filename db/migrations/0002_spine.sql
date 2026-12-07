-- P003: the database spine. The `app` schema for protected tables, the request-context parsers that every row policy
-- reads, the append-only helper, and the worker's grants on the platform queue. Run as owner_migrator only.
-- Context is bound by the API adapter with set_config(..., true) inside BEGIN (V3 p006). Absent, empty or malformed
-- values parse to null, and a null never equals an owner column, so every policy denies by default.
create schema app;
revoke all on schema app from public;
grant usage on schema app to app_user, app_worker;

create function app.actor_id() returns uuid
  language sql stable parallel safe set search_path = '' as $$
  select case when current_setting('try.actor_id', true) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then current_setting('try.actor_id', true)::uuid end
$$;
create function app.session_epoch() returns bigint
  language sql stable parallel safe set search_path = '' as $$
  select case when current_setting('try.session_epoch', true) ~ '^[1-9][0-9]{0,17}$'
              then current_setting('try.session_epoch', true)::bigint end
$$;
revoke all on function app.actor_id(), app.session_epoch() from public;
grant execute on function app.actor_id(), app.session_epoch() to app_user, app_worker;

-- Append-only (ED03 p028): payment events, ledger entries, grant events and receipts are never updated or deleted.
create function app.make_append_only(t regclass) returns void
  language plpgsql set search_path = '' as $$
begin
  execute format('revoke update, delete, truncate on %s from app_user, app_worker, app_guest, app_staff', t);
end
$$;
revoke all on function app.make_append_only(regclass) from public;

grant usage on schema platform to app_worker;
grant select, insert, update, delete on platform.jobs, platform.worker_heartbeats to app_worker;
grant usage, select on sequence platform.jobs_id_seq to app_worker;
