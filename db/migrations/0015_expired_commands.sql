-- P004 A.B for P002 A.L. Neither table owner may bypass the expiry or audit policy.
lock table app.idempotency_keys, app.audit_log in share row exclusive mode;
do $guard$
begin
  if 2 <> (select count(*) from pg_class
    where oid in ('app.idempotency_keys'::regclass, 'app.audit_log'::regclass)
      and relrowsecurity and relforcerowsecurity) then
    raise exception 'expected forced command and audit row security' using errcode='55000';
  end if;
end
$guard$;

-- FOR UPDATE needs row visibility for both SELECT and UPDATE. Reject actual writes.
create policy command_sweep on app.idempotency_keys to owner_migrator
  using (expires_at <= statement_timestamp()) with check (false);
create policy command_sweep_audit on app.audit_log for insert to owner_migrator
  with check (actor_kind='worker' and actor_ref='api' and action='idempotency.sweep'
    and subject is null and detail = jsonb_build_object('deleted', detail->'deleted')
    and jsonb_typeof(detail->'deleted')='number'
    and detail->>'deleted' ~ '^([1-9][0-9]?|[1-4][0-9]{2}|500)$');

create function app.sweep_expired_commands() returns integer
language plpgsql security definer set search_path=pg_catalog as $sweep$
declare
  removed integer;
begin
  with batch as (
    select id from app.idempotency_keys
    where expires_at <= statement_timestamp()
    order by expires_at limit 500 for update skip locked
  )
  delete from app.idempotency_keys k using batch where k.id=batch.id;
  get diagnostics removed = row_count;

  if removed > 0 then
    insert into app.audit_log(actor_kind,actor_ref,action,detail)
      values ('worker','api','idempotency.sweep',jsonb_build_object('deleted',removed));
    if not found then
      raise exception 'missing command sweep audit' using errcode='55000';
    end if;
  end if;
  return removed;
end
$sweep$;
revoke all on function app.sweep_expired_commands() from public;
grant execute on function app.sweep_expired_commands() to app_user;
