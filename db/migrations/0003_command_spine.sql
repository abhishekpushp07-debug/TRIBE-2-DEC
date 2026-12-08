-- P004: the command spine. Idempotency records, the outbox, the provider inbox, the audit log, session epochs and the
-- epoch function (D-144). All protected: ENABLE + FORCE row security, USING + WITH CHECK, least-privilege grants.
-- Worker context: the worker binds try.worker_id (and try.job_kind per job) with set_config(..., true) inside BEGIN.
-- Provider context: the webhook adapter binds try.channel only after the signature over the raw body was verified.
create function app.worker_id() returns text language sql stable parallel safe set search_path = '' as $$
  select case when current_setting('try.worker_id', true) ~ '^[a-z0-9][a-z0-9._-]{0,79}$' then current_setting('try.worker_id', true) end $$;
create function app.job_kind() returns text language sql stable parallel safe set search_path = '' as $$
  select case when current_setting('try.job_kind', true) ~ '^[a-z][a-z0-9_.]{0,63}$' then current_setting('try.job_kind', true) end $$;
create function app.channel() returns text language sql stable parallel safe set search_path = '' as $$
  select case when current_setting('try.channel', true) ~ '^[a-z][a-z0-9_]{0,31}$' then current_setting('try.channel', true) end $$;
revoke all on function app.worker_id(), app.job_kind(), app.channel() from public;
grant execute on function app.worker_id(), app.job_kind(), app.channel() to app_user, app_worker;

-- Session epochs: the trusted record a bound session_epoch is checked against (REQ-1211, REQ-1318).
create table app.session_epochs (
  actor_id   uuid primary key,
  epoch      bigint not null default 1 check (epoch > 0),
  updated_at timestamptz not null default now()
);
alter table app.session_epochs enable row level security;
alter table app.session_epochs force row level security;
create policy session_epochs_self_read on app.session_epochs for select to app_user
  using (actor_id = (select app.actor_id()) and epoch = (select app.session_epoch()));
create policy session_epochs_first on app.session_epochs for insert to app_user
  with check (actor_id = (select app.actor_id()) and epoch = 1);
grant select, insert on app.session_epochs to app_user;

create function app.epoch_ok() returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from app.session_epochs s where s.actor_id = app.actor_id() and s.epoch = app.session_epoch()) $$;
revoke all on function app.epoch_ok() from public;
grant execute on function app.epoch_ok() to app_user;

-- Audit log: append-only for everyone.
create table app.audit_log (
  id         uuid primary key default gen_random_uuid(),
  actor_kind text not null check (actor_kind in ('actor', 'worker', 'operator')),
  actor_ref  text not null,
  action     text not null check (action ~ '^[a-z][a-z0-9_.]{1,63}$'),
  subject    text,
  detail     jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_action_created_idx on app.audit_log (action, created_at);
alter table app.audit_log enable row level security;
alter table app.audit_log force row level security;
create policy audit_actor_write on app.audit_log for insert to app_user
  with check (actor_kind = 'actor' and actor_ref = (select app.actor_id())::text);
create policy audit_worker on app.audit_log for all to app_worker
  using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null and actor_kind in ('worker', 'operator'));
grant insert on app.audit_log to app_user;
grant select, insert on app.audit_log to app_worker;
select app.make_append_only('app.audit_log');

-- Log out everywhere (D-144): one SECURITY DEFINER function, fixed search_path, owned by the NOLOGIN role epoch_admin
-- whose only row access is the bound actor's own epoch row. Refuses any actor but the bound one with a current epoch.
create policy session_epochs_admin on app.session_epochs for all to epoch_admin
  using (actor_id = (select app.actor_id())) with check (actor_id = (select app.actor_id()));
create policy audit_epoch_admin on app.audit_log for insert to epoch_admin
  with check (action = 'session.logout_everywhere' and actor_ref = (select app.actor_id())::text);
grant usage on schema app to epoch_admin;
grant select, update on app.session_epochs to epoch_admin;
grant insert on app.audit_log to epoch_admin;
grant execute on function app.actor_id(), app.session_epoch() to epoch_admin;
create function app.logout_everywhere(p_actor uuid) returns bigint
  language plpgsql security definer set search_path = '' as $$
declare v_epoch bigint;
begin
  if p_actor is null or p_actor is distinct from app.actor_id() then raise exception 'logout_everywhere refused: not the bound actor' using errcode = '42501'; end if;
  update app.session_epochs set epoch = epoch + 1, updated_at = now()
    where actor_id = p_actor and epoch = app.session_epoch() returning epoch into v_epoch;
  if v_epoch is null then raise exception 'logout_everywhere refused: session is not current' using errcode = '42501'; end if;
  insert into app.audit_log (actor_kind, actor_ref, action, subject, detail)
    values ('actor', p_actor::text, 'session.logout_everywhere', p_actor::text, jsonb_build_object('new_epoch', v_epoch));
  return v_epoch;
end $$;
grant create on schema app to epoch_admin;  -- ALTER … OWNER needs it at that moment only
alter function app.logout_everywhere(uuid) owner to epoch_admin;
revoke create on schema app from epoch_admin;
revoke all on function app.logout_everywhere(uuid) from public;
grant execute on function app.logout_everywhere(uuid) to app_user;

-- Idempotency (REQ-1301..1306). response_ref holds references only; long-lived secrets are refused by a CHECK.
create table app.idempotency_keys (
  id              uuid primary key default gen_random_uuid(),
  actor_id        uuid not null,
  operation       text not null check (operation ~ '^[a-z][a-z0-9_.]{1,63}$'),
  key             text not null check (key ~ '^[A-Za-z0-9_-]{8,128}$'),
  request_hash    text not null check (request_hash ~ '^[0-9a-f]{64}$'),
  status          text not null default 'pending' check (status in ('pending', 'done')),
  response_status integer check (response_status between 100 and 599),
  response_ref    jsonb,
  created_at      timestamptz not null default now(),
  expires_at      timestamptz not null,
  unique (actor_id, operation, key),
  check (response_ref is null or not (response_ref ?| array['token', 'secret', 'signed_url', 'url', 'link', 'password', 'otp']))
);
create index idempotency_keys_expires_at_idx on app.idempotency_keys (expires_at);
alter table app.idempotency_keys enable row level security;
alter table app.idempotency_keys force row level security;
create policy idempotency_owner on app.idempotency_keys for all to app_user
  using (actor_id = (select app.actor_id()) and (select app.epoch_ok()))
  with check (actor_id = (select app.actor_id()) and (select app.epoch_ok()));
grant select, insert, update on app.idempotency_keys to app_user;

-- Outbox (REQ-1307..1311, 1316). Written in the command's transaction; claimed by workers with SKIP LOCKED.
create table app.outbox_events (
  id          uuid primary key default gen_random_uuid(),
  topic       text not null check (topic ~ '^[a-z][a-z0-9_.]{1,63}$'),
  payload     jsonb not null default '{}'::jsonb,
  op_key      text not null unique check (length(op_key) between 8 and 200),
  actor_id    uuid,
  subject_id  uuid,
  state       text not null default 'queued' check (state in ('queued', 'leased', 'done', 'skipped_stale', 'dead')),
  attempts    integer not null default 0 check (attempts >= 0),
  run_after   timestamptz not null default now(),
  leased_by   text,
  lease_until timestamptz,
  last_error  text,
  done_at     timestamptz,
  created_at  timestamptz not null default now(),
  check ((state = 'leased') = (leased_by is not null and lease_until is not null))
);
create index outbox_events_claim_idx on app.outbox_events (run_after, id) where state = 'queued';
create index outbox_events_lease_idx on app.outbox_events (lease_until) where state = 'leased';
create index outbox_events_state_idx on app.outbox_events (state);
alter table app.outbox_events enable row level security;
alter table app.outbox_events force row level security;
create policy outbox_command_write on app.outbox_events for insert to app_user
  with check ((actor_id = (select app.actor_id()) and (select app.epoch_ok())) or (actor_id is null and (select app.channel()) is not null));
-- ON CONFLICT checks the new row against SELECT policies too, so the writer may see (only the op_key of) its own intents.
create policy outbox_command_read on app.outbox_events for select to app_user
  using ((actor_id = (select app.actor_id()) and (select app.epoch_ok())) or (actor_id is null and (select app.channel()) is not null));
create policy outbox_worker on app.outbox_events for all to app_worker
  using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant insert, select (op_key) on app.outbox_events to app_user;  -- ON CONFLICT (op_key) needs to read the arbiter column only
grant execute on function app.epoch_ok() to app_worker;
grant select, insert, update on app.outbox_events to app_worker;

-- Provider inbox (REQ-1312, 1313): one accepted row per (channel, merchant, event id); a different digest is review.
create table app.provider_inbox (
  id          uuid primary key default gen_random_uuid(),
  channel     text not null check (channel ~ '^[a-z][a-z0-9_]{0,31}$'),
  merchant    text not null check (length(merchant) between 1 and 64),
  event_id    text not null check (length(event_id) between 1 and 128),
  digest      text not null check (digest ~ '^[0-9a-f]{64}$'),
  state       text not null default 'accepted' check (state in ('accepted', 'review', 'applied')),
  payload     jsonb not null,
  received_at timestamptz not null
);
create unique index provider_inbox_intake_uidx on app.provider_inbox (channel, merchant, event_id) where state <> 'review';
create index provider_inbox_event_idx on app.provider_inbox (channel, merchant, event_id);
alter table app.provider_inbox enable row level security;
alter table app.provider_inbox force row level security;
create policy inbox_channel on app.provider_inbox for all to app_user
  using (channel = (select app.channel())) with check (channel = (select app.channel()));
create policy inbox_worker on app.provider_inbox for all to app_worker
  using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, insert on app.provider_inbox to app_user;
grant select, update on app.provider_inbox to app_worker;
