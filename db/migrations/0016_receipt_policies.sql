-- P004 A.F/N. Make the implicit 0011 write predicate explicit.
alter policy command_actor on app.idempotency_keys
  with check (actor_id = (select actor_id from app.session_epochs
    where actor_id::text collate "C" = current_setting('try.actor_id', true)
      and epoch > 0 and epoch::text collate "C" = current_setting('try.session_epoch', true)));

-- Only the fresh 0011 table owns command_access. Leave installed grants alone.
do $fresh$
begin
  if exists(select from pg_constraint where conrelid='app.idempotency_keys'::regclass
    and conname='p004_receipt_identity' and contype='p') then
    alter policy command_access on app.idempotency_keys
      using (actor_id::text collate "C" = (select current_setting('try.actor_id',true)))
      with check (actor_id::text collate "C" = (select current_setting('try.actor_id',true)));
  end if;
end
$fresh$;

-- Both identities matter. The restrictive 0014 boundary still denies direct API access.
-- A migrator connecting as itself cannot inspect or edit deliveries.
drop policy event_writer on app.provider_inbox;
-- Earlier permissive grants combine with OR. Keep login checks mandatory.
create policy event_login on app.provider_inbox as restrictive to owner_migrator
  using (session_user='app_user') with check (session_user='app_user');
create policy event_read on app.provider_inbox for select to owner_migrator
  using (session_user='app_user');
create policy event_insert on app.provider_inbox for insert to owner_migrator
  with check (session_user='app_user' and (
    (state='accepted' and pending_since is not null)
    or (state='review' and pending_since is null)));

-- SELECT FOR UPDATE locks even a previously applied original during a duplicate.
create policy event_change on app.provider_inbox for update to owner_migrator
  using (session_user='app_user' and state<>'review')
  with check (session_user='app_user' and (
    (state='accepted' and pending_since is not null)
    or (state='applied' and pending_since is null)));

-- Claim and completion share the same role. Confirm a claim did not finish the work.
create or replace function app.pending_delivery(p_channel text,p_merchant text)
returns table(receipt uuid,event_id text,digest text,kind text,ref text)
language plpgsql security definer set search_path=pg_catalog as $claim$
declare
  claimed text;
begin
  with candidate as (
    select id from app.provider_inbox
    where channel=p_channel and merchant=p_merchant
      and pending_since is not null and state='accepted'
    order by pending_since,id limit 1 for update skip locked
  )
  update app.provider_inbox as e set pending_since=statement_timestamp()
    from candidate where e.id=candidate.id
    returning e.id,e.event_id,e.digest,e.payload->>'kind',e.payload->>'ref',e.state
    into receipt,event_id,digest,kind,ref,claimed;
  if not found then return; end if;
  if claimed is distinct from 'accepted' then
    raise exception 'a claim cannot complete a delivery' using errcode='42501';
  end if;
  return next;
end
$claim$;
