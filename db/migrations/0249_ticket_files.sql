-- VD-624.07: a picture or a short clip beside a question. What arrives at the store is looked at and drawn again by the media worker
-- before anybody can open it; what was sent, with its place and camera, leaves the store.
create table app.ticket_files (
  id          uuid primary key default uuidv7(),
  ticket_id   uuid not null references app.tickets (id) on delete cascade,
  account_id  uuid not null references app.accounts (id),                  -- who added it
  type        text not null check (type in ('image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime', 'video/webm')),
  bytes       integer not null check (bytes between 1 and 20971520),
  checksum    text not null check (checksum ~ '^[A-Za-z0-9+/]{43}=$'),     -- SHA-256 of what was sent
  sent_key    text unique,                                                 -- where it arrives; null once it has left the store
  clean_key   text unique,                                                 -- what may be seen
  state       text not null default 'sending' check (state in ('sending', 'checking', 'ready', 'refused')),
  reason      text check (reason ~ '^[A-Z][A-Z_]{1,40}$'),
  tries       integer not null default 0,
  lease_until timestamptz,
  created_at  timestamptz not null default now(),
  unique (ticket_id, checksum),
  check ((state = 'ready') = (clean_key is not null) and (state = 'refused') = (reason is not null))
);
create index ticket_files_account_idx on app.ticket_files (account_id);
create index ticket_files_work_idx on app.ticket_files (created_at) where sent_key is not null;

alter table app.ticket_files enable row level security; alter table app.ticket_files force row level security;
create policy ticket_files_channel on app.ticket_files for select to app_user using (exists (select from app.tickets t where t.id = ticket_id));
create policy ticket_files_erase on app.ticket_files for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
create policy ticket_files_worker on app.ticket_files for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select (id, ticket_id, type, bytes, checksum, sent_key, clean_key, state, reason, created_at) on app.ticket_files to app_user;
grant select, delete, update (type, sent_key, clean_key, state, reason, tries, lease_until) on app.ticket_files to app_worker;
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, why, label, takes) values
  ('ticket_files', 'account_id = $1', 0, 'pictures and clips beside a question; the worker takes them out of the store first', 'Files of these questions / इन सवालों की फ़ाइलें', 'type, bytes, state, created_at');
alter table app.data_map force row level security;

-- Where the file may arrive. The same file asked for again is the same row, a refused one too. No row: five are there already.
create function app.ticket_file_start(p_ticket uuid, p_type text, p_bytes integer, p_checksum text) returns table (id uuid, key text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  perform app.ticket_turn((select t.channel_id from app.tickets t where t.id = p_ticket));
  if (select count(*) >= 20 or count(*) filter (where f.state <> 'refused') >= 5 from app.ticket_files f where f.ticket_id = p_ticket and f.checksum <> p_checksum) then return; end if;
  return query insert into app.ticket_files as f (ticket_id, account_id, type, bytes, checksum, sent_key)
    values (p_ticket, app.me(), p_type, p_bytes, p_checksum, 'm/' || p_ticket || '/' || gen_random_uuid())
    on conflict (ticket_id, checksum) do update set created_at = now(), state = 'sending', reason = null, tries = 0, sent_key = coalesce(f.sent_key, excluded.sent_key)
      where f.state = 'sending' or (f.state = 'refused' and f.sent_key is null) returning f.id, f.sent_key;
  if not found then raise exception 'this file was sent already' using errcode = 'TS004'; end if;
end $$;
-- It has arrived: the worker looks at it next.
create function app.ticket_file_sent(p_ticket uuid, p_file uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform app.ticket_turn((select t.channel_id from app.tickets t where t.id = p_ticket));
  update app.ticket_files set state = 'checking' where id = p_file and ticket_id = p_ticket and state = 'sending';
end $$;
-- For the staff member on the ticket alone, and each look is written down.
create function app.ticket_file_see(p_ticket uuid, p_file uuid) returns table (key text, type text) language plpgsql security definer set search_path = '' as $$
declare v app.tickets;
begin
  if not app.has_role('support') then raise exception 'not staff' using errcode = 'TS003'; end if;
  select t.* into v from app.tickets t where t.id = p_ticket;
  if v.id is not null and v.handler_id is distinct from app.me() then raise exception 'take the ticket first' using errcode = 'TS003'; end if;
  return query select f.clean_key, f.type from app.ticket_files f where f.id = p_file and f.ticket_id = v.id and f.state = 'ready';
  if not found then raise exception 'no such file' using errcode = 'TS001'; end if;
  perform app.log_act('ticket.file', v.id, v.account_id, v.reason);
end $$;
do $$ declare f text; begin
  foreach f in array array['app.ticket_file_start(uuid, text, integer, text)', 'app.ticket_file_sent(uuid, uuid)', 'app.ticket_file_see(uuid, uuid)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
end $$;
