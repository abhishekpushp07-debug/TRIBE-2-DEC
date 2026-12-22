-- P004 A.C. 0011 added the two restrictions to every ledger but granted
-- DELETE only on a fresh install. Check them under the policy change lock.
do $upgrade$
begin
  lock table app.idempotency_keys in access exclusive mode;
  if not exists (
    select from pg_class where oid = 'app.idempotency_keys'::regclass
      and relrowsecurity and relforcerowsecurity
  ) or 2 <> (
    select count(*) from pg_policies
    where schemaname = 'app' and tablename = 'idempotency_keys'
      and permissive = 'RESTRICTIVE' and roles = '{app_user}'::name[]
      and qual <> 'true'
      and ((policyname = 'command_actor' and cmd = 'ALL')
        or (policyname = 'command_expired' and cmd = 'DELETE'))
  ) or exists (
    select from pg_policy where polrelid = 'app.idempotency_keys'::regclass
      and polname = 'command_expiry_grant'
  ) then
    raise exception 'expected the guarded command ledger' using errcode = '55000';
  end if;

  if not has_table_privilege('app_user', 'app.idempotency_keys', 'DELETE') then
    -- A SELECT policy alone cannot authorize deletion. This policy also
    -- records exactly when the matching grant must be undone on rollback.
    create policy command_expiry_grant on app.idempotency_keys
      for delete to app_user using (expires_at <= statement_timestamp());
    grant delete on app.idempotency_keys to app_user;
  end if;
end
$upgrade$;
