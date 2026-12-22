-- P004 A.N. Preserve the installed ledger. Old accepted rows are not retry requests.
do $install$
begin
  if to_regclass('app.provider_inbox') is null then
    create table app.provider_inbox(
      id uuid constraint p004_event_identity primary key,
      channel text not null, merchant text not null, event_id text not null,
      digest text not null, state text not null, payload jsonb not null,
      received_at timestamptz not null
    );
    create unique index event_original on app.provider_inbox(channel,merchant,event_id)
      where state <> 'review';
    create index event_lookup on app.provider_inbox(channel,merchant,event_id,digest);
  end if;
end
$install$;

alter table app.provider_inbox
  enable row level security, force row level security, add column pending_since timestamptz;
alter table app.provider_inbox add constraint event_pending_facts check (
  pending_since is null or coalesce((
    payload = jsonb_build_object('kind',payload->>'kind','ref',payload->>'ref')
    and (payload->>'kind') collate "C" ~ '^[A-Za-z0-9_.:-]{1,128}$'
    and (payload->>'ref') collate "C" ~ '^[A-Za-z0-9_.:-]{1,128}$'
  ),false)) not valid;
create index event_pending on app.provider_inbox(channel,merchant,pending_since,id)
  where pending_since is not null;

-- Even permissive historical grants must not make the ledger a public query API.
create policy event_boundary on app.provider_inbox as restrictive
  to app_user,app_worker using(false) with check(false);
create policy event_writer on app.provider_inbox to owner_migrator using(true) with check(true);

create function app.record_delivery(
  p_channel text,p_merchant text,p_event text,p_digest text,p_kind text,p_ref text
) returns table(decision text,receipt uuid)
language plpgsql security definer set search_path=pg_catalog as $intake$
declare
  fact jsonb;
  original text;
  new_id uuid;
  field text;
begin
  foreach field in array array[p_channel,p_merchant,p_event,p_kind,p_ref] loop
    if field is null or field collate "C" !~ '^[A-Za-z0-9_.:-]{1,128}$' then
      raise exception 'invalid event field' using errcode='22023';
    end if;
  end loop;
  if p_digest is null or p_digest collate "C" !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid event digest' using errcode='22023';
  end if;
  fact := jsonb_build_object('kind',p_kind,'ref',p_ref);
  insert into app.provider_inbox
    (id,channel,merchant,event_id,digest,state,payload,received_at,pending_since)
    values (gen_random_uuid(),p_channel,p_merchant,p_event,p_digest,'accepted',fact,now(),now())
    on conflict (channel,merchant,event_id) where state <> 'review'
    do nothing returning id into new_id;
  if found then
    return query select 'accepted'::text,new_id;
    return;
  end if;

  -- The unique index chooses one original. Serialize conflicting digests on that row.
  select digest into strict original from app.provider_inbox
    where channel=p_channel and merchant=p_merchant and event_id=p_event
      and state <> 'review' for update;
  if original = p_digest then
    return query select 'duplicate'::text,null::uuid;
    return;
  end if;
  if not exists (select from app.provider_inbox
      where channel=p_channel and merchant=p_merchant and event_id=p_event
        and digest=p_digest and state='review') then
    insert into app.provider_inbox
      (id,channel,merchant,event_id,digest,state,payload,received_at)
      values(gen_random_uuid(),p_channel,p_merchant,p_event,p_digest,'review',fact,now())
      returning id into strict new_id;
  end if;
  return query select 'review'::text,null::uuid;
end
$intake$;

-- Call inside the projection transaction. Rotate a failed item behind other pending work.
create function app.pending_delivery(p_channel text,p_merchant text)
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

create function app.finish_delivery(p_receipt uuid,p_channel text,p_merchant text)
returns boolean language plpgsql security definer set search_path=pg_catalog as $finish$
begin
  update app.provider_inbox set state='applied',pending_since=null
    where id=p_receipt and channel=p_channel and merchant=p_merchant
      and state='accepted' and pending_since is not null;
  return found;
end
$finish$;

revoke all on function app.record_delivery(text,text,text,text,text,text),
  app.pending_delivery(text,text),app.finish_delivery(uuid,text,text) from public;
grant execute on function app.record_delivery(text,text,text,text,text,text),
  app.pending_delivery(text,text),app.finish_delivery(uuid,text,text) to app_user;
