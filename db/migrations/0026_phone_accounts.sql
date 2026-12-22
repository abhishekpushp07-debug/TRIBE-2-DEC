-- VD-121 to VD-123 (D-196): an account is a phone number and a PIN. The e-mail and OIDC pieces go. There is no production
-- data: a database that still holds an old account stops at the first new NOT NULL column, and nothing is changed.
drop function app.sign_in(text, text, text, bytea, boolean, integer, uuid, text, timestamptz);
drop function app.email_seen_elsewhere(uuid);
drop function app.auth_tx_open(text, text, bytea, bytea, text, text, integer);
drop function app.auth_tx_consume(bytea, text);
drop table app.auth_transactions, app.eligibility_verdicts;

-- No column holds a readable number. phone_hash finds it, keyed with a secret the database does not have; phone_sealed gives
-- it back to whoever has that secret; phone_key says which secret made both, so the secret can be changed. pin_hash holds its
-- own secret's number, cost and salt.
alter table app.accounts
  drop column issuer,
  drop column subject,
  drop column email,
  add column phone_key smallint not null check (phone_key > 0),
  add column phone_hash bytea not null unique check (length(phone_hash) = 32),
  add column phone_sealed text not null check (length(phone_sealed) between 20 and 200),
  add column pin_hash text not null check (pin_hash like '$argon2id$%'),
  add column pin_reset_at timestamptz,
  add column age_declared_at timestamptz not null,
  add column terms_version text not null check (terms_version ~ '^[0-9]{4}-[0-9]{2}$'),
  add column last_used_on date not null default current_date;
grant select (phone_sealed, pin_reset_at) on app.accounts to app_user;

-- device_hash is the SHA-256 of the 32 random bytes the app keeps on the phone. known_since is when this phone
-- first signed in here, so a phone that signs in again is no news to the others. end_reason is what the ended phone is told.
alter table app.sessions
  add column device_hash bytea not null check (length(device_hash) = 32),
  add column last_seen_on date not null default current_date,
  add column known_since timestamptz not null default now(),
  add column end_reason text check (end_reason in ('signed_out', 'replaced', 'ended', 'pin_changed'));
create unique index sessions_one_per_phone on app.sessions (account_id, device_hash) where revoked_at is null;
create index sessions_ended_idx on app.sessions (revoked_at) where revoked_at is not null;
grant select (last_seen_on, known_since) on app.sessions to app_user;

-- A bound phone signs in with the PIN alone. The binding outlives sign-out; ending the phone from another one removes it.
create table app.bound_phones (
  device_hash bytea not null check (length(device_hash) = 32),
  account_id  uuid not null references app.accounts (id) on delete cascade,
  bound_at    timestamptz not null default now(),
  primary key (device_hash, account_id)
);
create index bound_phones_account_idx on app.bound_phones (account_id);

-- One row per code asked for. The rows of the last day are also the count of codes and wrong tries, and hold the 24 hour
-- wait of a number that gave a birth date under 18 (the date itself is never stored).
create table app.otp_challenges (
  id             uuid primary key,
  account_id     uuid references app.accounts (id) on delete cascade,
  phone_key      smallint not null,
  phone_hash     bytea not null check (length(phone_hash) = 32),
  phone_sealed   text not null,
  device_hash    bytea not null check (length(device_hash) = 32),
  purpose        text not null check (purpose in ('sign_in', 'pin_reset', 'after_reset', 'new_number')),
  code_hash      bytea not null check (length(code_hash) = 32),
  state          text not null default 'sent' check (state in ('sent', 'verified', 'used')),
  tries          smallint not null default 0 check (tries between 0 and 5),
  age_refused_at timestamptz,
  expires_at     timestamptz not null default now() + interval '5 minutes',
  created_at     timestamptz not null default now()
);
create index otp_challenges_account_idx on app.otp_challenges (account_id);
create index otp_challenges_phone_idx on app.otp_challenges (phone_hash, created_at);
create index otp_challenges_device_idx on app.otp_challenges (device_hash, created_at);
create index otp_challenges_expires_idx on app.otp_challenges (expires_at);

-- Tries. 'number:<account>' counts the wrong PINs of unknown phones together and 'phone:<account>:<device>' those of one known
-- phone alone, so a stranger never locks the owner out; strikes are its locks. The rest count one hour: 'device:' and 'address:'
-- wrong PINs over all numbers, 'codes:<address>' wrong codes, 'checks:<path>' right PINs too; there strikes = 1 says that the
-- hour's alarm was raised.
create table app.pin_tries (
  key          text collate "C" primary key,
  failures     integer not null default 0 check (failures >= 0),
  strikes      smallint not null default 0,
  locked_until timestamptz,
  since        timestamptz not null default now()
);
create index pin_tries_since_idx on app.pin_tries (since);

-- Codes sent a day by the whole app: the stop that keeps the SMS money.
create table app.sms_days (
  day  date primary key,
  sent integer not null check (sent > 0)
);

-- Help with a lost number: public, and the same for a number without an account. Staff decide later.
drop policy recovery_self_read on app.recovery_requests;
drop policy recovery_self_open on app.recovery_requests;
drop policy request_scope on app.recovery_requests;
revoke all on app.recovery_requests from app_user;
drop index app.recovery_requests_one_open;
alter table app.recovery_requests
  drop column email,
  drop column note,
  alter column account_id drop not null,
  add column phone_key smallint not null,
  add column phone_hash bytea not null check (length(phone_hash) = 32),
  add column phone_sealed text not null,
  add column device_hash bytea not null check (length(device_hash) = 32),
  add column reason text not null check (reason in ('forgot_pin', 'number_reissued', 'lost_number'));
create unique index recovery_requests_one_open on app.recovery_requests (device_hash)
  where state in ('open', 'proof_needed');
create index recovery_requests_device_idx on app.recovery_requests (device_hash, requested_at);

alter table app.bound_phones enable row level security;   alter table app.bound_phones force row level security;
alter table app.otp_challenges enable row level security; alter table app.otp_challenges force row level security;
alter table app.pin_tries enable row level security;      alter table app.pin_tries force row level security;
alter table app.sms_days enable row level security;       alter table app.sms_days force row level security;

-- No application role reads these tables: only the functions of 0027, and the worker the one code it is about to send.
create policy bound_phones_auth on app.bound_phones for all to auth_admin
  using ((select app.auth_op()) is not null) with check ((select app.auth_op()) is not null);
create policy otp_challenges_auth on app.otp_challenges for all to auth_admin
  using ((select app.auth_op()) is not null) with check ((select app.auth_op()) is not null);
create policy pin_tries_auth on app.pin_tries for all to auth_admin
  using ((select app.auth_op()) is not null) with check ((select app.auth_op()) is not null);
create policy sms_days_auth on app.sms_days for all to auth_admin
  using ((select app.auth_op()) is not null) with check ((select app.auth_op()) is not null);
create policy recovery_auth on app.recovery_requests for all to auth_admin
  using ((select app.auth_op()) is not null) with check ((select app.auth_op()) is not null);
create policy otp_challenges_worker on app.otp_challenges for select to app_worker
  using ((select app.worker_id()) is not null and (select app.job_kind()) = 'code.send');
grant select, insert, update, delete on app.bound_phones, app.otp_challenges, app.pin_tries, app.sms_days to auth_admin;
grant select, insert on app.recovery_requests to auth_admin;
grant delete on app.sessions to auth_admin;
grant select (id, state, expires_at) on app.otp_challenges to app_worker;

drop policy outbox_auth_write on app.outbox_events;
drop policy outbox_auth_read on app.outbox_events;
create policy outbox_auth_write on app.outbox_events for insert to auth_admin
  with check (topic in ('account.created', 'session.revoked', 'pin.changed', 'number.changed', 'code.send', 'recovery.opened')
    and (select app.auth_op()) is not null);
create policy outbox_auth_read on app.outbox_events for select to auth_admin
  using (topic in ('account.created', 'session.revoked', 'pin.changed', 'number.changed', 'code.send', 'recovery.opened')
    and (select app.auth_op()) is not null);
drop policy accounts_worker_reread on app.accounts;
create policy accounts_worker_reread on app.accounts for select to app_worker
  using ((select app.worker_id()) is not null
    and (select app.job_kind()) in ('account.created', 'session.revoked', 'pin.changed', 'number.changed'));

-- A login lives 180 days from its last use. The first use of a day writes that day and moves the end; a shared phone keeps its
-- twelve hours. An ended login still says why it ended, and nothing else.
drop function app.session_actor(bytea);
create function app.session_actor(p_token_hash bytea)
returns table (session_id uuid, account_id uuid, generation bigint, shared boolean, expires_at timestamptz, ended text)
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('try.auth_op', 'session_actor', true);
  select s.account_id into account_id from app.sessions s
    where s.token_hash = p_token_hash and s.last_seen_on < current_date and s.revoked_at is null and s.expires_at > now();
  if account_id is not null then  -- the account before its session, as everywhere (0027)
    update app.accounts a set last_used_on = current_date where a.id = account_id and a.last_used_on < current_date;
    update app.sessions s set last_seen_on = current_date, expires_at = case when s.shared then s.expires_at else now() + interval '180 days' end
      where s.token_hash = p_token_hash and s.last_seen_on < current_date and s.revoked_at is null and s.expires_at > now();
  end if;
  return query select s.id, s.account_id, s.generation, s.shared, s.expires_at, null::text
    from app.sessions s join app.session_epochs e on e.actor_id = s.account_id and e.epoch = s.generation
    join app.accounts a on a.id = s.account_id and a.status = 'active'
   where s.token_hash = p_token_hash and s.revoked_at is null and s.expires_at > now();
  if not found then
    return query select null::uuid, null::uuid, null::bigint, null::boolean, null::timestamptz, s.end_reason
      from app.sessions s where s.token_hash = p_token_hash and s.revoked_at is not null;
  end if;
  perform set_config('try.auth_op', '', true);
end $$;

-- What every API process reads each three seconds, so an ended phone's ten-minute token stops within five.
create function app.ended_sessions(p_seconds integer) returns table (session_id uuid, reason text)
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('try.auth_op', 'ended_sessions', true);
  return query select s.id, s.end_reason from app.sessions s where s.revoked_at > now() - make_interval(secs => p_seconds);
  perform set_config('try.auth_op', '', true);
end $$;

-- Asked in the round trip of every private COMMIT, which a failure stops: does the caller's epoch still stand? Under an older
-- one row security hides everything, so what the call read or did not find means nothing. A call that moved the epoch itself
-- stands: the row then carries this transaction's own number.
create function app.epoch_held() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('try.auth_op', 'epoch_held', true);
  if not exists (select from app.session_epochs e where e.actor_id = app.actor_id()
      and (e.epoch = app.session_epoch() or e.xmin = pg_current_xact_id_if_assigned()::xid)) then
    raise exception 'the session epoch moved' using errcode = '28000';
  end if;
  perform set_config('try.auth_op', '', true);
end $$;

-- As before, plus the bindings: every other phone needs a code again. The session comes from the server, never the request.
create or replace function app.revoke_other_sessions(p_session uuid)
returns table (revoked integer, generation bigint)
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := app.actor_id();
begin
  perform set_config('try.auth_op', 'revoke', true);
  perform from app.accounts a where a.id = v_actor for no key update;  -- a sign-in under way ends before this or starts after it
  if not exists (
    select from app.sessions s
    where s.id = p_session and s.account_id = v_actor and s.generation = app.session_epoch()
      and s.revoked_at is null and s.expires_at > now()
  ) then
    raise exception 'revoke refused: session is not current' using errcode = '42501';
  end if;

  generation := app.logout_everywhere(v_actor);
  update app.sessions s set revoked_at = now(), end_reason = 'ended'
    where s.account_id = v_actor and s.id <> p_session and s.revoked_at is null;
  get diagnostics revoked = row_count;
  update app.sessions s set generation = revoke_other_sessions.generation where s.id = p_session;
  delete from app.bound_phones b where b.account_id = v_actor
    and b.device_hash <> (select s.device_hash from app.sessions s where s.id = p_session);
  insert into app.outbox_events (topic, payload, op_key, actor_id, subject_id)
    values ('session.revoked', jsonb_build_object('revoked', revoked, 'generation', generation),
            'session.revoked:' || v_actor || ':' || generation, v_actor, p_session);
  perform set_config('try.auth_op', '', true);
  return next;
end $$;

-- End one session of the caller's account. p_unbind ends the phone behind it, whatever session it has by now, and makes it need
-- a code again. False: not the caller's.
drop function app.end_session(uuid);
create function app.end_session(p_session uuid, p_unbind boolean default false) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_device bytea;
begin
  perform set_config('try.auth_op', 'end_session', true);
  perform from app.accounts a where a.id = app.actor_id() and p_unbind for no key update;
  select s.device_hash into v_device from app.sessions s where s.id = p_session and s.account_id = app.actor_id();
  update app.sessions s set revoked_at = now(), end_reason = case when p_unbind then 'ended' else 'signed_out' end
    where s.account_id = app.actor_id() and s.revoked_at is null and (s.id = p_session or p_unbind and s.device_hash = v_device);
  if p_unbind then
    delete from app.bound_phones b where b.account_id = app.actor_id() and b.device_hash = v_device;
  end if;
  perform set_config('try.auth_op', '', true);
  return v_device is not null;
end $$;

-- The same rows and the same answer for a number with and without an account. One open request per phone. Asked again, the phone
-- hears where its request stands; a decided one answers for its number until its days are over, then a new one can start.
create function app.recovery_open(p_key integer, p_phones bytea[], p_sealed text, p_device bytea, p_reason text)
returns table (request_id uuid, request_state text)
language plpgsql security definer set search_path = '' as $$
declare v_open constant text[] := array['open', 'proof_needed'];
begin
  perform set_config('try.auth_op', 'recovery_open', true);
  for i in 1..2 loop
    select r.id, r.state into request_id, request_state from app.recovery_requests r
     where r.device_hash = p_device and (r.state = any (v_open) or r.phone_hash = any (p_phones) and r.expires_at > now())
     order by r.state = any (v_open) desc, r.requested_at desc limit 1;
    exit when found;
    insert into app.recovery_requests (account_id, phone_key, phone_hash, phone_sealed, device_hash, reason, state, reason_code)
      values ((select a.id from app.accounts a where a.phone_hash = any (p_phones) limit 1), p_key, p_phones[1], p_sealed, p_device, p_reason,
              'proof_needed', 'PROOF_NEEDED')
      on conflict (device_hash) where state in ('open', 'proof_needed') do nothing;
  end loop;
  perform set_config('try.auth_op', '', true);
  return next;
end $$;

grant create on schema app to auth_admin;  -- ALTER … OWNER needs it at that moment only
do $$ declare f text; begin
  foreach f in array array['app.session_actor(bytea)', 'app.ended_sessions(integer)', 'app.epoch_held()', 'app.end_session(uuid,boolean)',
    'app.recovery_open(integer,bytea[],text,bytea,text)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('alter function %s owner to auth_admin', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
end $$;
revoke create on schema app from auth_admin;
