-- Back to e-mail and OIDC accounts, with empty tables: a phone account has no issuer to return to.
truncate app.accounts, app.session_epochs cascade;

drop policy accounts_worker_reread on app.accounts;
create policy accounts_worker_reread on app.accounts for select to app_worker
  using ((select app.worker_id()) is not null and (select app.job_kind()) in ('account.created', 'session.revoked'));
drop policy outbox_auth_write on app.outbox_events;
drop policy outbox_auth_read on app.outbox_events;
create policy outbox_auth_write on app.outbox_events for insert to auth_admin
  with check (topic in ('account.created', 'session.revoked') and actor_id is not null and (select app.auth_op()) is not null);
create policy outbox_auth_read on app.outbox_events for select to auth_admin
  using (topic in ('account.created', 'session.revoked') and (select app.auth_op()) is not null);

drop function app.recovery_open(integer, bytea[], text, bytea, text);
drop function app.epoch_held();
drop function app.ended_sessions(integer);
drop policy recovery_auth on app.recovery_requests;
revoke all on app.recovery_requests from auth_admin;
drop index app.recovery_requests_one_open, app.recovery_requests_device_idx;
alter table app.recovery_requests
  drop column phone_key,
  drop column phone_hash,
  drop column phone_sealed,
  drop column device_hash,
  drop column reason,
  alter column account_id set not null,
  add column email text not null check (length(email) <= 320 and email like '%_@_%'),
  add column note text check (note is null or length(note) <= 500);
create unique index recovery_requests_one_open on app.recovery_requests (account_id) where state in ('open', 'proof_needed');
create policy recovery_self_read on app.recovery_requests for select to app_user
  using (account_id = (select app.actor_id()) and (select app.epoch_ok()));
create policy recovery_self_open on app.recovery_requests for insert to app_user
  with check (account_id = (select app.actor_id()) and (select app.epoch_ok()) and state in ('open', 'proof_needed'));
create policy request_scope on app.recovery_requests as restrictive for all to app_user
  using (account_id = (select actor_id from app.session_epochs))
  with check (account_id = (select actor_id from app.session_epochs));
grant select, insert (account_id, email, note, state, reason_code) on app.recovery_requests to app_user;

drop table app.sms_days, app.pin_tries, app.otp_challenges, app.bound_phones;
drop index app.sessions_one_per_phone, app.sessions_ended_idx;
alter table app.sessions drop column device_hash, drop column last_seen_on, drop column known_since, drop column end_reason;
revoke delete on app.sessions from auth_admin;
alter table app.accounts
  drop column phone_key,
  drop column phone_hash,
  drop column phone_sealed,
  drop column pin_hash,
  drop column pin_reset_at,
  drop column age_declared_at,
  drop column terms_version,
  drop column last_used_on,
  add column issuer text not null check (issuer ~ '^https?://[^ ]{3,200}$'),
  add column subject text not null check (length(subject) between 1 and 255),
  add column email text check (email is null or (length(email) <= 320 and email like '%_@_%')),
  add unique (issuer, subject);
create index accounts_email_idx on app.accounts (email);

create table app.auth_transactions (
  id             uuid primary key default gen_random_uuid(),
  client_id      text not null check (client_id ~ '^[a-z][a-z0-9-]{2,63}$'),
  return_route   text not null check (length(return_route) <= 300),
  state_hash     bytea not null unique check (length(state_hash) = 32),
  nonce_hash     bytea not null check (length(nonce_hash) = 32),
  code_challenge text not null check (length(code_challenge) between 4 and 128),
  idem_key       text not null check (length(idem_key) between 8 and 128),
  consumed_key   text,
  consumed_at    timestamptz,
  account_id     uuid references app.accounts (id) on delete set null,
  expires_at     timestamptz not null,
  created_at     timestamptz not null default now(),
  unique (client_id, idem_key),
  check ((consumed_at is null) = (consumed_key is null))
);
create index auth_transactions_account_idx on app.auth_transactions (account_id);
create index auth_transactions_expires_idx on app.auth_transactions (expires_at);

create table app.eligibility_verdicts (
  issuer     text not null,
  subject    text not null,
  verdict    text not null check (verdict in ('adult', 'minor', 'pending')),
  verdict_at timestamptz not null,
  primary key (issuer, subject)
);

alter table app.auth_transactions enable row level security;    alter table app.auth_transactions force row level security;
alter table app.eligibility_verdicts enable row level security; alter table app.eligibility_verdicts force row level security;
create policy eligibility_auth on app.eligibility_verdicts for all to auth_admin
  using ((select app.auth_op()) is not null) with check ((select app.auth_op()) is not null);
create policy auth_tx_auth on app.auth_transactions for all to auth_admin
  using ((select app.auth_op()) is not null) with check ((select app.auth_op()) is not null);
grant select, insert, update on app.auth_transactions, app.eligibility_verdicts to auth_admin;

drop function app.session_actor(bytea);
create function app.session_actor(p_token_hash bytea)
returns table (session_id uuid, account_id uuid, generation bigint, shared boolean, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('try.auth_op', 'session_actor', true);
  return query select s.id, s.account_id, s.generation, s.shared, s.expires_at
    from app.sessions s join app.session_epochs e on e.actor_id = s.account_id and e.epoch = s.generation
    join app.accounts a on a.id = s.account_id and a.status = 'active'
   where s.token_hash = p_token_hash and s.revoked_at is null and s.expires_at > now();
  perform set_config('try.auth_op', '', true);
end $$;

create or replace function app.revoke_other_sessions(p_session uuid)
returns table (revoked integer, generation bigint)
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := app.actor_id();
begin
  perform set_config('try.auth_op', 'revoke', true);
  if not exists (
    select from app.sessions s
    where s.id = p_session and s.account_id = v_actor and s.generation = app.session_epoch()
      and s.revoked_at is null and s.expires_at > now()
  ) then
    raise exception 'revoke refused: session is not current' using errcode = '42501';
  end if;

  generation := app.logout_everywhere(v_actor);
  update app.sessions s set revoked_at = now()
    where s.account_id = v_actor and s.id <> p_session and s.revoked_at is null;
  get diagnostics revoked = row_count;
  update app.sessions s set generation = revoke_other_sessions.generation where s.id = p_session;
  insert into app.outbox_events (topic, payload, op_key, actor_id, subject_id)
    values ('session.revoked', jsonb_build_object('revoked', revoked, 'generation', generation),
            'session.revoked:' || v_actor || ':' || generation, v_actor, p_session);
  perform set_config('try.auth_op', '', true);
  return next;
end $$;

drop function app.end_session(uuid, boolean);
create function app.end_session(p_session uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_ok boolean;
begin
  perform set_config('try.auth_op', 'end_session', true);
  update app.sessions s set revoked_at = now() where s.id = p_session and s.account_id = app.actor_id() and s.revoked_at is null;
  v_ok := found;
  perform set_config('try.auth_op', '', true);
  return v_ok;
end $$;

create function app.auth_tx_open(p_client text, p_return text, p_state_hash bytea, p_nonce_hash bytea, p_challenge text, p_idem text, p_ttl_seconds integer)
returns table (id uuid, reused boolean, expires_at timestamptz) language plpgsql security definer set search_path = '' as $$
declare v app.auth_transactions;
begin
  perform set_config('try.auth_op', 'auth_tx_open', true);
  insert into app.auth_transactions (client_id, return_route, state_hash, nonce_hash, code_challenge, idem_key, expires_at)
    values (p_client, p_return, p_state_hash, p_nonce_hash, p_challenge, p_idem, now() + make_interval(secs => p_ttl_seconds))
    on conflict (client_id, idem_key) do nothing returning * into v;
  if v.id is not null then perform set_config('try.auth_op', '', true); return query select v.id, false, v.expires_at; return; end if;
  select * into v from app.auth_transactions t where t.client_id = p_client and t.idem_key = p_idem;
  perform set_config('try.auth_op', '', true); return query select v.id, true, v.expires_at;
end $$;

create function app.auth_tx_consume(p_state_hash bytea, p_key text)
returns table (outcome text, id uuid, nonce_hash bytea, code_challenge text, return_route text, client_id text)
language plpgsql security definer set search_path = '' as $$
declare v app.auth_transactions;
begin
  perform set_config('try.auth_op', 'auth_tx_consume', true);
  update app.auth_transactions t set consumed_at = now(), consumed_key = p_key
    where t.state_hash = p_state_hash and t.consumed_at is null and t.expires_at > now() returning * into v;
  if v.id is not null then perform set_config('try.auth_op', '', true); return query select 'consumed', v.id, v.nonce_hash, v.code_challenge, v.return_route, v.client_id; return; end if;
  select * into v from app.auth_transactions t where t.state_hash = p_state_hash;
  if v.id is null then perform set_config('try.auth_op', '', true); return query select 'unknown', null::uuid, null::bytea, null::text, null::text, null::text;
  elsif v.consumed_key = p_key then perform set_config('try.auth_op', '', true); return query select 'replay_same_key', v.id, v.nonce_hash, v.code_challenge, v.return_route, v.client_id;
  elsif v.consumed_at is not null then perform set_config('try.auth_op', '', true); return query select 'already_consumed', v.id, null::bytea, null::text, null::text, null::text;
  else perform set_config('try.auth_op', '', true); return query select 'expired', v.id, null::bytea, null::text, null::text, null::text;
  end if;
end $$;

create function app.sign_in(p_issuer text, p_subject text, p_email text, p_token_hash bytea, p_shared boolean, p_ttl_seconds integer,
  p_tx uuid default null, p_verdict text default 'adult', p_verdict_at timestamptz default now())
returns table (account_id uuid, session_id uuid, generation bigint, created boolean, expires_at timestamptz, outcome text)
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_created boolean := false; v_gen bigint; v_status text; v_verdict text; s app.sessions;
begin
  perform set_config('try.auth_op', 'sign_in', true);
  select * into s from app.sessions x where x.token_hash = p_token_hash;
  if s.id is not null then
    perform set_config('try.auth_op', '', true); return query select s.account_id, s.id, s.generation, false, s.expires_at, 'replayed'; return;
  end if;
  insert into app.eligibility_verdicts as e (issuer, subject, verdict, verdict_at) values (p_issuer, p_subject, p_verdict, p_verdict_at)
    on conflict (issuer, subject) do update set verdict = excluded.verdict, verdict_at = excluded.verdict_at where excluded.verdict_at > e.verdict_at;
  select a.id into v_id from app.accounts a where a.issuer = p_issuer and a.subject = p_subject;
  if v_id is null then
    select e.verdict into v_verdict from app.eligibility_verdicts e where e.issuer = p_issuer and e.subject = p_subject;
    if v_verdict is distinct from 'adult' or p_verdict <> 'adult' then
      perform set_config('try.auth_op', '', true); return query select null::uuid, null::uuid, null::bigint, false, null::timestamptz, 'not_eligible'; return;
    end if;
    insert into app.accounts (issuer, subject, email) values (p_issuer, p_subject, p_email)
      on conflict on constraint accounts_issuer_subject_key do nothing returning id into v_id;
    if v_id is not null then
      v_created := true;
      insert into app.session_epochs (actor_id, epoch) values (v_id, 1);
      insert into app.outbox_events (topic, payload, op_key, actor_id, subject_id)
        values ('account.created', jsonb_build_object('account_id', v_id, 'issuer', p_issuer), 'account.created:' || v_id, v_id, v_id);
    else
      select a.id into v_id from app.accounts a where a.issuer = p_issuer and a.subject = p_subject;
    end if;
  end if;
  select a.status into v_status from app.accounts a where a.id = v_id;
  if v_status <> 'active' then
    perform set_config('try.auth_op', '', true); return query select null::uuid, null::uuid, null::bigint, false, null::timestamptz, 'account_' || v_status; return;
  end if;
  select e.epoch into v_gen from app.session_epochs e where e.actor_id = v_id;
  insert into app.sessions (account_id, generation, token_hash, shared, expires_at)
    values (v_id, v_gen, p_token_hash, p_shared, now() + make_interval(secs => p_ttl_seconds)) returning * into s;
  if p_tx is not null then update app.auth_transactions t set account_id = v_id where t.id = p_tx; end if;
  perform set_config('try.auth_op', '', true);
  return query select v_id, s.id, s.generation, v_created, s.expires_at, case when v_created then 'created' else 'signed_in' end;
end $$;

create function app.email_seen_elsewhere(p_account uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v boolean;
begin
  perform set_config('try.auth_op', 'email_hint', true);
  select exists (select 1 from app.accounts me join app.accounts other on other.email = me.email and other.id <> me.id
                  where me.id = p_account and me.email is not null) into v;
  perform set_config('try.auth_op', '', true);
  return v;
end $$;

grant create on schema app to auth_admin;  -- ALTER … OWNER needs it at that moment only
do $$ declare f text; begin
  foreach f in array array['app.session_actor(bytea)', 'app.auth_tx_open(text,text,bytea,bytea,text,text,integer)', 'app.auth_tx_consume(bytea,text)',
    'app.sign_in(text,text,text,bytea,boolean,integer,uuid,text,timestamptz)', 'app.end_session(uuid)', 'app.email_seen_elsewhere(uuid)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('alter function %s owner to auth_admin', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
end $$;
revoke create on schema app from auth_admin;
