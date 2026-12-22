drop policy event_change on app.provider_inbox;
drop policy event_insert on app.provider_inbox;
drop policy event_login on app.provider_inbox;
drop policy event_read on app.provider_inbox;
create policy event_writer on app.provider_inbox to owner_migrator using(true) with check(true);

create or replace function app.pending_delivery(p_channel text,p_merchant text)
returns table(receipt uuid,event_id text,digest text,kind text,ref text)
language sql security definer set search_path=pg_catalog as $claim$
  with candidate as (
    select id from app.provider_inbox
    where channel=p_channel and merchant=p_merchant
      and pending_since is not null and state='accepted'
    order by pending_since,id limit 1 for update skip locked
  )
  update app.provider_inbox as e set pending_since=statement_timestamp()
    from candidate where e.id=candidate.id
    returning e.id,e.event_id,e.digest,e.payload->>'kind',e.payload->>'ref'
$claim$;

-- ALTER POLICY cannot clear an explicit check. Restore the original implicit checks.
do $fresh$
begin
  if exists(select from pg_constraint where conrelid='app.idempotency_keys'::regclass
    and conname='p004_receipt_identity' and contype='p') then
    drop policy command_access on app.idempotency_keys;
    create policy command_access on app.idempotency_keys to app_user using (true);
  end if;
end
$fresh$;
drop policy command_actor on app.idempotency_keys;
create policy command_actor on app.idempotency_keys as restrictive for all to app_user
  using (actor_id = (select actor_id from app.session_epochs
    where actor_id::text collate "C" = current_setting('try.actor_id', true)
      and epoch > 0 and epoch::text collate "C" = current_setting('try.session_epoch', true)));
