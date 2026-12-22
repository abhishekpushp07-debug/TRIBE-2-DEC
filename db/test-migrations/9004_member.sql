-- TEST-ONLY. "insert into app.accounts (id) values ($1)" is enough for a test that needs an account and no sign-in.
alter table app.accounts
  alter column phone_key set default 1,
  alter column phone_hash set default sha256(convert_to(gen_random_uuid()::text, 'UTF8')),
  alter column phone_sealed set default 'sealed number of a phone',
  alter column pin_hash set default '$argon2id$none',
  alter column age_declared_at set default now(),
  alter column terms_version set default '2026-12';
-- The old sign-in's name and first six arguments, for tests that need a signed-in phone and not sign-in itself.
-- One (issuer, subject) is one account; every call is another phone of it. The PIN hash matches no PIN.
create function app.sign_in(p_issuer text, p_subject text, p_email text, p_token_hash bytea, p_shared boolean, p_ttl_seconds integer)
returns table (account_id uuid, session_id uuid, generation bigint, created boolean, expires_at timestamptz, outcome text)
language plpgsql security definer set search_path = '' as $$
declare v_number bytea := sha256(convert_to(p_issuer || ' ' || p_subject, 'UTF8'));
begin
  perform set_config('try.auth_op', 'sign_in', true);
  insert into app.accounts (phone_hash) values (v_number)
    on conflict (phone_hash) do nothing returning id into account_id;
  created := account_id is not null;
  if created then
    insert into app.session_epochs (actor_id, epoch) values (account_id, 1);
    insert into app.outbox_events (topic, op_key, actor_id, subject_id)
      values ('account.created', 'account.created:' || account_id, account_id, account_id);
  else
    select a.id into account_id from app.accounts a where a.phone_hash = v_number;
  end if;
  select e.epoch into generation from app.session_epochs e where e.actor_id = account_id;
  insert into app.sessions as s (account_id, generation, token_hash, device_hash, shared, expires_at)
    values (sign_in.account_id, sign_in.generation, p_token_hash, sha256(p_token_hash), p_shared, now() + make_interval(secs => p_ttl_seconds))
    returning s.id, s.expires_at into session_id, expires_at;
  outcome := case when created then 'created' else 'signed_in' end;
  perform set_config('try.auth_op', '', true);
  return next;
end $$;
grant create on schema app to auth_admin;  -- ALTER … OWNER needs it at that moment only
alter function app.sign_in(text, text, text, bytea, boolean, integer) owner to auth_admin;
revoke create on schema app from auth_admin;
revoke all on function app.sign_in(text, text, text, bytea, boolean, integer) from public;
grant execute on function app.sign_in(text, text, text, bytea, boolean, integer) to app_user;
