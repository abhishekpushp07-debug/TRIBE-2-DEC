-- Remove only our grant. A fresh install already had DELETE before 0013.
do $undo$
begin
  lock table app.idempotency_keys in access exclusive mode;
  if exists (
    select from pg_policy where polrelid = 'app.idempotency_keys'::regclass
      and polname = 'command_expiry_grant'
  ) then
    revoke delete on app.idempotency_keys from app_user;
    drop policy command_expiry_grant on app.idempotency_keys;
  end if;
end
$undo$;
