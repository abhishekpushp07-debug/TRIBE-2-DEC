-- Do not erase an accepted delivery or a fresh ledger that has stored evidence.
lock table app.provider_inbox in access exclusive mode;
do $check$
begin
  if exists(select from app.provider_inbox where pending_since is not null) then
    raise exception 'pending provider events remain' using errcode='55000';
  end if;
  if exists(select from pg_constraint where conrelid='app.provider_inbox'::regclass
      and conname='p004_event_identity' and contype='p')
      and exists(select from app.provider_inbox) then
    raise exception 'provider evidence remains' using errcode='55000';
  end if;
end
$check$;
drop function app.record_delivery(text,text,text,text,text,text),
  app.pending_delivery(text,text),app.finish_delivery(uuid,text,text);
drop policy event_boundary on app.provider_inbox;
drop policy event_writer on app.provider_inbox;
alter table app.provider_inbox drop column pending_since;
do $undo$
begin
  if exists(select from pg_constraint where conrelid='app.provider_inbox'::regclass
      and conname='p004_event_identity' and contype='p') then
    drop table app.provider_inbox;
  end if;
end
$undo$;
