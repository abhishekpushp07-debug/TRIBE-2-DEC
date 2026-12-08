-- P007 / A02: accounts, sessions, sign-in attempts and recovery requests (ED03 Engineering p058–p060).
-- One account per (issuer, subject); never merged by email (R1). Session tokens are opaque and stored only as a SHA-256
-- hash, bound to the account and its session generation (the D-144 epoch). Every table: ENABLE + FORCE row security.
-- Writes before an actor exists (sign-in) go through SECURITY DEFINER functions owned by the NOLOGIN role auth_admin.

create table app.accounts (
  id                 uuid primary key default gen_random_uuid(),
  issuer             text not null check (issuer ~ '^https?://[^ ]{3,200}$'),
  subject            text not null check (length(subject) between 1 and 255),
  email              text check (email is null or (length(email) <= 320 and email like '%_@_%')),
  status             text not null default 'active' check (status in ('active', 'locked', 'closed')),
  session_generation bigint not null default 1 check (session_generation > 0),
  created_at         timestamptz not null default now(),
  unique (issuer, subject)
);
create index accounts_email_idx on app.accounts (email);

create table app.sessions (
  id           uuid primary key default gen_random_uuid(),
  account_id   uuid not null references app.accounts (id) on delete cascade,
  generation   bigint not null check (generation > 0),
  token_hash   bytea not null unique check (length(token_hash) = 32),
  device_label text check (device_label is null or length(device_label) <= 80),
  shared       boolean not null default false,
  expires_at   timestamptz not null,
  revoked_at   timestamptz,
  created_at   timestamptz not null default now()
);
create index sessions_account_idx on app.sessions (account_id, revoked_at);
create index sessions_expires_idx on app.sessions (expires_at);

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

create table app.recovery_requests (
  id           uuid primary key default gen_random_uuid(),
  account_id   uuid not null references app.accounts (id) on delete cascade,
  email        text not null check (length(email) <= 320 and email like '%_@_%'),
  note         text check (note is null or length(note) <= 500),
  state        text not null default 'open' check (state in ('open', 'proof_needed', 'approved', 'rejected', 'expired')),
  reason_code  text check (reason_code is null or reason_code ~ '^[A-Z][A-Z_]{1,40}$'),
  requested_at timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '14 days',
  decided_at   timestamptz,
  decided_by   text,
  check ((state in ('approved', 'rejected')) = (decided_at is not null))
);
create index recovery_requests_account_idx on app.recovery_requests (account_id, state);
create index recovery_requests_state_idx on app.recovery_requests (state, expires_at);
create unique index recovery_requests_one_open on app.recovery_requests (account_id) where state in ('open', 'proof_needed');

-- The latest age verdict per (issuer, subject), from the issuer's signed token (V3 Step 02). A verdict older than the one
-- held never replaces it, so a stale success cannot undo a newer denial. Only the sign-in function reads or writes it.
create table app.eligibility_verdicts (
  issuer     text not null,
  subject    text not null,
  verdict    text not null check (verdict in ('adult', 'minor', 'pending')),
  verdict_at timestamptz not null,
  primary key (issuer, subject)
);

-- Declared deviation (P007 requirement): drafts arrive in B01 (P012); until then an account-owned probe row proves the
-- partition and row-security rules that drafts will follow.
create table app.draft_probes (
  id         uuid primary key default gen_random_uuid(),
  account_id uuid not null references app.accounts (id) on delete cascade,
  title      text not null check (length(title) between 1 and 120),
  created_at timestamptz not null default now()
);
create index draft_probes_account_idx on app.draft_probes (account_id, created_at);

alter table app.accounts enable row level security;          alter table app.accounts force row level security;
alter table app.sessions enable row level security;          alter table app.sessions force row level security;
alter table app.auth_transactions enable row level security; alter table app.auth_transactions force row level security;
alter table app.recovery_requests enable row level security; alter table app.recovery_requests force row level security;
alter table app.eligibility_verdicts enable row level security; alter table app.eligibility_verdicts force row level security;
alter table app.draft_probes enable row level security;      alter table app.draft_probes force row level security;

-- app_user: an account sees only itself, its own sessions (never the hash) and its own recovery requests, with a current epoch.
create policy accounts_self on app.accounts for select to app_user using (id = (select app.actor_id()) and (select app.epoch_ok()));
create policy sessions_self on app.sessions for select to app_user using (account_id = (select app.actor_id()) and (select app.epoch_ok()));
create policy recovery_self_read on app.recovery_requests for select to app_user
  using (account_id = (select app.actor_id()) and (select app.epoch_ok()));
create policy recovery_self_open on app.recovery_requests for insert to app_user
  with check (account_id = (select app.actor_id()) and (select app.epoch_ok()) and state in ('open', 'proof_needed'));
create policy draft_probes_self on app.draft_probes for all to app_user
  using (account_id = (select app.actor_id()) and (select app.epoch_ok())) with check (account_id = (select app.actor_id()) and (select app.epoch_ok()));
grant select (id, status, session_generation, created_at) on app.accounts to app_user;
grant select (id, account_id, generation, device_label, shared, expires_at, revoked_at, created_at) on app.sessions to app_user;
grant select, insert (account_id, email, note, state, reason_code) on app.recovery_requests to app_user;
grant select, insert (account_id, title) on app.draft_probes to app_user;

create function app.recovery_opened() returns trigger language plpgsql set search_path = '' as $$
begin
  insert into app.outbox_events (topic, payload, op_key, actor_id, subject_id)
    values ('recovery.opened', jsonb_build_object('request_id', new.id), 'recovery.opened:' || new.id, new.account_id, new.id);
  return new;
end $$;
create trigger recovery_requests_opened after insert on app.recovery_requests for each row execute function app.recovery_opened();

-- auth_admin: the definer functions' only row access. Its policies hold only while one of those functions has bound
-- try.auth_op (and they clear it before returning), so membership in auth_admin alone reads nothing.
create function app.auth_op() returns text language sql stable parallel safe set search_path = '' as $$
  select case when current_setting('try.auth_op', true) ~ '^[a-z_]{3,40}$' then current_setting('try.auth_op', true) end $$;
revoke all on function app.auth_op() from public;
grant usage on schema app to auth_admin;
grant execute on function app.auth_op() to auth_admin;
create policy accounts_auth on app.accounts for all to auth_admin using ((select app.auth_op()) is not null) with check ((select app.auth_op()) is not null);
create policy sessions_auth on app.sessions for all to auth_admin using ((select app.auth_op()) is not null) with check ((select app.auth_op()) is not null);
create policy eligibility_auth on app.eligibility_verdicts for all to auth_admin using ((select app.auth_op()) is not null) with check ((select app.auth_op()) is not null);
create policy auth_tx_auth on app.auth_transactions for all to auth_admin using ((select app.auth_op()) is not null) with check ((select app.auth_op()) is not null);
create policy session_epochs_auth_read on app.session_epochs for select to auth_admin using ((select app.auth_op()) is not null);
create policy session_epochs_auth_first on app.session_epochs for insert to auth_admin with check (epoch = 1 and (select app.auth_op()) = 'sign_in');
create policy outbox_auth_write on app.outbox_events for insert to auth_admin
  with check (topic in ('account.created', 'session.revoked') and actor_id is not null and (select app.auth_op()) is not null);
create policy outbox_auth_read on app.outbox_events for select to auth_admin using (topic in ('account.created', 'session.revoked') and (select app.auth_op()) is not null);
grant select, insert, update on app.accounts, app.sessions, app.auth_transactions, app.eligibility_verdicts to auth_admin;
grant select, insert on app.session_epochs to auth_admin;
grant insert, select (op_key) on app.outbox_events to auth_admin;
grant execute on function app.actor_id(), app.session_epoch(), app.epoch_ok(), app.logout_everywhere(uuid) to auth_admin;

-- Open a sign-in attempt once per (client, Idempotency-Key). The API checks the client and return route are registered.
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

-- Consume a state exactly once (R2). A retry with the same callback key is told so (R3); anything else grants nothing.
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

-- Sign in: the account is created once per (issuer, subject) even when callbacks race; a token hash seen before returns
-- its own session (a lost response retried). account.created is emitted only by the call that created the account.
-- A new account needs the current verdict to be 'adult'; the verdict is recorded first and kept even when refused.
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

-- Resolve a bearer token before any actor is bound: live, unexpired, not revoked, and its generation is the current epoch.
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

-- Sign out every other device (R4): the D-144 epoch function moves the generation on, which ends every other session at
-- its next check; the calling session is rebound to the new generation.
create function app.revoke_other_sessions(p_session uuid)
returns table (revoked integer, generation bigint) language plpgsql security definer set search_path = '' as $$
declare v_actor uuid := app.actor_id(); v_epoch bigint; v_n integer;
begin
  perform set_config('try.auth_op', 'revoke', true);
  if not exists (select 1 from app.sessions s where s.id = p_session and s.account_id = v_actor and s.revoked_at is null
                   and s.generation = app.session_epoch() and s.expires_at > now()) then
    raise exception 'revoke refused: session is not current' using errcode = '42501';
  end if;
  v_epoch := app.logout_everywhere(v_actor);
  update app.sessions s set revoked_at = now() where s.account_id = v_actor and s.id <> p_session and s.revoked_at is null;
  get diagnostics v_n = row_count;
  update app.sessions s set generation = v_epoch where s.id = p_session;
  update app.accounts a set session_generation = v_epoch where a.id = v_actor;
  insert into app.outbox_events (topic, payload, op_key, actor_id, subject_id)
    values ('session.revoked', jsonb_build_object('revoked', v_n, 'generation', v_epoch), 'session.revoked:' || v_actor || ':' || v_epoch, v_actor, p_session);
  perform set_config('try.auth_op', '', true); return query select v_n, v_epoch;
end $$;

-- A signed-in device ends its own session (sign out, or a shared phone closing).
create function app.end_session(p_session uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_ok boolean;
begin
  perform set_config('try.auth_op', 'end_session', true);
  update app.sessions s set revoked_at = now() where s.id = p_session and s.account_id = app.actor_id() and s.revoked_at is null;
  v_ok := found;
  perform set_config('try.auth_op', '', true);
  return v_ok;
end $$;

grant create on schema app to auth_admin;  -- ALTER … OWNER needs it at that moment only
do $$ declare f text; begin
  foreach f in array array['app.auth_tx_open(text,text,bytea,bytea,text,text,integer)', 'app.auth_tx_consume(bytea,text)',
    'app.sign_in(text,text,text,bytea,boolean,integer,uuid,text,timestamptz)', 'app.session_actor(bytea)', 'app.revoke_other_sessions(uuid)', 'app.end_session(uuid)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('alter function %s owner to auth_admin', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
end $$;
revoke create on schema app from auth_admin;
