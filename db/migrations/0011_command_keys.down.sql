-- Run in the migration transaction. Never remove a populated receipt ledger.
lock table app.idempotency_keys in access exclusive mode;
drop trigger keep_command_identity on app.idempotency_keys;
drop function app.keep_command_identity();
drop policy command_expired on app.idempotency_keys;
drop policy command_finish on app.idempotency_keys;
drop policy command_start on app.idempotency_keys;
drop policy command_actor on app.idempotency_keys;
alter table app.idempotency_keys drop constraint command_result, drop constraint command_input;
do $undo$
begin
  if exists (select from pg_constraint where conrelid='app.idempotency_keys'::regclass
             and contype='p' and conname='p004_receipt_identity') then
    -- The table owner must see all receipts during this locked emptiness check.
    alter table app.idempotency_keys no force row level security;
    if exists (select from app.idempotency_keys) then
      raise exception 'command receipts remain' using errcode='55000';
    end if;
    drop table app.idempotency_keys;
  end if;
end
$undo$;
