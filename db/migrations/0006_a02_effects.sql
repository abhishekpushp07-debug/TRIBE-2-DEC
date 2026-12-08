-- P007 P–Q: the A02 outbox consumers and the recovery history. The worker re-reads current rows (only while bound to
-- the matching job kind), writes one audit effect per op key, and moves recovery requests with who, why and the
-- previous state appended to an append-only history.
create policy accounts_worker_reread on app.accounts for select to app_worker
  using ((select app.worker_id()) is not null and (select app.job_kind()) in ('account.created', 'session.revoked'));
grant select (id, status) on app.accounts to app_worker;
create policy recovery_worker on app.recovery_requests for select to app_worker
  using ((select app.worker_id()) is not null and (select app.job_kind()) in ('recovery.opened', 'recovery.decide'));
create policy recovery_worker_decide on app.recovery_requests for update to app_worker
  using ((select app.worker_id()) is not null and (select app.job_kind()) = 'recovery.decide')
  with check ((select app.worker_id()) is not null and (select app.job_kind()) = 'recovery.decide');
grant select (id, account_id, state), update (state, decided_at, decided_by, reason_code) on app.recovery_requests to app_worker;

-- One audit effect per (action, op key): a second delivery of the same job inserts nothing.
create unique index audit_log_op_key_idx on app.audit_log (action, (detail ->> 'op_key')) where detail ? 'op_key';

create table app.recovery_request_history (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid not null references app.recovery_requests (id) on delete cascade,
  from_state text not null,
  to_state   text not null,
  by_ref     text not null check (length(by_ref) between 3 and 120),
  why        text not null check (why ~ '^[A-Z][A-Z_]{1,40}$'),
  at         timestamptz not null default now()
);
create index recovery_request_history_request_idx on app.recovery_request_history (request_id, at);
alter table app.recovery_request_history enable row level security;
alter table app.recovery_request_history force row level security;
create policy recovery_history_worker on app.recovery_request_history for all to app_worker
  using ((select app.worker_id()) is not null and (select app.job_kind()) = 'recovery.decide')
  with check ((select app.worker_id()) is not null and (select app.job_kind()) = 'recovery.decide');
grant select, insert on app.recovery_request_history to app_worker;
select app.make_append_only('app.recovery_request_history');

-- The only way a recovery request changes state (staff tooling arrives later; this is its tested interface).
create function app.recovery_transition(p_id uuid, p_to text, p_by text, p_why text) returns text
language plpgsql set search_path = '' as $$
declare v_from text;
begin
  select r.state into v_from from app.recovery_requests r where r.id = p_id for update;
  if v_from is null then raise exception 'recovery request not found' using errcode = 'P0002'; end if;
  if v_from in ('approved', 'rejected', 'expired') then raise exception 'transition not allowed: % is final', v_from using errcode = '42501'; end if;
  if not ((v_from = 'open' and p_to in ('proof_needed', 'rejected', 'expired')) or (v_from = 'proof_needed' and p_to in ('approved', 'rejected', 'expired'))) then
    raise exception 'transition not allowed: % to %', v_from, p_to using errcode = '42501';
  end if;
  update app.recovery_requests r set state = p_to, reason_code = p_why,
    decided_at = case when p_to in ('approved', 'rejected') then now() end, decided_by = case when p_to in ('approved', 'rejected') then p_by end
   where r.id = p_id;
  insert into app.recovery_request_history (request_id, from_state, to_state, by_ref, why) values (p_id, v_from, p_to, p_by, p_why);
  return v_from;
end $$;
revoke all on function app.recovery_transition(uuid, text, text, text) from public;
grant execute on function app.recovery_transition(uuid, text, text, text) to app_worker;
