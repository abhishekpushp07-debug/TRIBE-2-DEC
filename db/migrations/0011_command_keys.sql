-- P004 A.B/F. Keep applied receipts in place. A clean installation can start here.
do $install$
begin
  if to_regclass('app.idempotency_keys') is null then
    create table app.idempotency_keys (
      id uuid default gen_random_uuid() constraint p004_receipt_identity primary key,
      actor_id uuid not null,
      operation text not null,
      key text not null,
      request_hash text not null,
      status text not null default 'pending',
      response_status integer,
      response_ref jsonb,
      created_at timestamptz not null default now(),
      expires_at timestamptz not null,
      unique (actor_id, operation, key)
    );
    create index command_expiry on app.idempotency_keys(expires_at);
    grant select, insert, update (status, response_status, response_ref), delete
      on app.idempotency_keys to app_user;
    create policy command_access on app.idempotency_keys to app_user using (true);
  end if;
end
$install$;

-- Do not scan or rewrite old outcomes during the upgrade.
alter table app.idempotency_keys
  enable row level security,
  force row level security,
  add constraint command_input check (
    octet_length(operation) between 1 and 128 and octet_length(key) between 1 and 255
    and request_hash collate "C" ~ '^[0-9a-f]{64}$' and isfinite(expires_at)
  ) not valid,
  add constraint command_result check (
    (status = 'pending' and response_status is null and response_ref is null) or
    (status = 'done' and response_status is not null and response_status between 200 and 299
      and response_ref is not null and jsonb_typeof(response_ref) = 'object')
  ) not valid;

-- A single lookup for the transaction's authenticated account. USING also applies
-- to proposed rows in an ALL policy when WITH CHECK is omitted.
create policy command_actor on app.idempotency_keys as restrictive for all to app_user
  using (actor_id = (select actor_id from app.session_epochs
    where actor_id::text collate "C" = current_setting('try.actor_id', true)
      and epoch > 0 and epoch::text collate "C" = current_setting('try.session_epoch', true)));
create policy command_start on app.idempotency_keys as restrictive for insert to app_user
  with check (status = 'pending');
create policy command_finish on app.idempotency_keys as restrictive for update to app_user
  using (status = 'pending' and expires_at > statement_timestamp())
  with check (status = 'done');
create policy command_expired on app.idempotency_keys as restrictive for delete to app_user
  using (expires_at <= statement_timestamp());

-- Also guard installations whose earlier table-level grants allowed any column.
create function app.keep_command_identity() returns trigger
language plpgsql set search_path = pg_catalog as $identity$
begin
  if (new.id, new.actor_id, new.operation, new.key, new.request_hash, new.created_at, new.expires_at)
     is distinct from
     (old.id, old.actor_id, old.operation, old.key, old.request_hash, old.created_at, old.expires_at) then
    raise exception 'command identity cannot change' using errcode = '42501';
  end if;
  return new;
end
$identity$;
revoke all on function app.keep_command_identity() from public;
create trigger keep_command_identity before update on app.idempotency_keys
  for each row execute function app.keep_command_identity();
