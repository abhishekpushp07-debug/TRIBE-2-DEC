-- VD-121, VD-122: the steps of sign-in before an account is known. Each runs as auth_admin and only while it has bound
-- try.auth_op. The API makes every hash; the database counts, decides and records, so the limits hold for all processes.
-- A number comes as its hashes: the first with today's secret, the rest with others that may name an account.
-- Two calls for one account take their rows in one order: the account first, then a code, the counts, the sessions. Among the
-- counts the paths of the account come first, then the phone, then the address.

-- What allows a PIN try: a verified code of this phone, a binding of this phone, or a live session. A number alone never does.
create function app.pin_proof(p_challenge uuid, p_phones bytea[], p_device bytea, p_session uuid)
returns table (account_id uuid, path text, pin_hash text, phone_sealed text)
language sql stable set search_path = '' as $$
  select a.id, 'number:' || a.id, a.pin_hash, a.phone_sealed
    from app.otp_challenges c join app.accounts a on a.id = c.account_id and a.status = 'active'
   where c.id = p_challenge and c.device_hash = p_device and c.purpose in ('sign_in', 'after_reset')
     and c.state = 'verified' and c.expires_at > now()
  union all
  select a.id, 'phone:' || a.id || ':' || encode(b.device_hash, 'hex'), a.pin_hash, a.phone_sealed
    from app.bound_phones b join app.accounts a on a.id = b.account_id and a.status = 'active'
   where b.device_hash = p_device and a.phone_hash = any (p_phones)
  union all
  select a.id, 'phone:' || a.id || ':' || encode(s.device_hash, 'hex'), a.pin_hash, a.phone_sealed
    from app.sessions s join app.accounts a on a.id = s.account_id and a.status = 'active'
   where s.id = p_session and s.account_id = app.actor_id() and s.generation = app.session_epoch()
     and s.revoked_at is null and s.expires_at > now()
$$;

-- One session per account and phone; a personal phone stays bound.
create function app.open_session(p_account uuid, p_device bytea, p_token bytea, p_shared boolean, p_label text)
returns table (session_id uuid, generation bigint, expires_at timestamptz)
language plpgsql set search_path = '' as $$
begin
  update app.accounts a set last_used_on = current_date where a.id = p_account;  -- also one sign-in at a time per account
  update app.sessions s set revoked_at = now(), end_reason = 'replaced'
    where s.account_id = p_account and s.device_hash = p_device and s.revoked_at is null;
  if not p_shared then
    insert into app.bound_phones (device_hash, account_id) values (p_device, p_account) on conflict do nothing;
  end if;
  return query insert into app.sessions as s (account_id, generation, token_hash, device_hash, device_label, shared, known_since, expires_at)
    select p_account, e.epoch, p_token, p_device, p_label, p_shared,
           coalesce((select b.bound_at from app.bound_phones b where b.device_hash = p_device and b.account_id = p_account), now()),
           now() + case when p_shared then interval '12 hours' else interval '180 days' end
      from app.session_epochs e where e.actor_id = p_account
    returning s.id, s.generation, s.expires_at;
end $$;

-- No code of this account opens anything any more. A minute back: a call that began earlier and waited for the account has an
-- older now().
create function app.codes_end(p_account uuid) returns void language sql set search_path = '' as $$
  update app.otp_challenges c set expires_at = now() - interval '1 minute' where c.account_id = p_account and c.expires_at > now()
$$;

-- One more for a key in this hour. Returns how many there are.
create function app.count_hour(p_key text) returns integer language sql set search_path = '' as $$
  insert into app.pin_tries as t (key, failures) values (p_key, 1)
    on conflict (key) do update set failures = case when t.since < now() - interval '1 hour' then 1 else t.failures + 1 end,
      strikes = case when t.since < now() - interval '1 hour' then 0 else t.strikes end,
      since = case when t.since < now() - interval '1 hour' then now() else t.since end
    returning t.failures
$$;
-- True for the first caller in the key's hour: the one who raises its alarm.
create function app.first_this_hour(p_key text) returns boolean language sql set search_path = '' as $$
  update app.pin_tries t set strikes = 1 where t.key = p_key and t.strikes = 0 returning true
$$;

-- A new PIN clears the counts of every path but p_but. The caller does this before it touches any other count.
create function app.paths_end(p_account uuid, p_but text) returns void language sql set search_path = '' as $$
  -- A range, not LIKE: under row security only a range follows the primary key.
  delete from app.pin_tries t where t.key is distinct from p_but and (t.key = 'number:' || p_account
    or t.key >= 'phone:' || p_account || ':' and t.key < 'phone:' || p_account || ';')
$$;

-- A new PIN ends every live code and every other session; with p_only ("not me") that one phone alone, which is unknown again.
-- The caller has bound and locked the account and cleared its paths.
create function app.pin_write(p_account uuid, p_pin text, p_keep uuid, p_only uuid) returns bigint
language plpgsql set search_path = '' as $$
declare v_epoch bigint;
begin
  update app.accounts a set pin_hash = p_pin where a.id = p_account;
  perform app.codes_end(p_account);
  if p_only is null then
    v_epoch := app.logout_everywhere(p_account);
    update app.sessions s set revoked_at = now(), end_reason = 'pin_changed'
      where s.account_id = p_account and s.revoked_at is null and s.id is distinct from p_keep;
    update app.sessions s set generation = v_epoch where s.id = p_keep;
  else
    v_epoch := app.session_epoch();
    perform app.end_session(p_only, true), set_config('try.auth_op', 'pin_write', true);
  end if;
  insert into app.outbox_events (topic, op_key, actor_id, subject_id)
    values ('pin.changed', 'pin.changed:' || p_account || ':' || case when p_only is null then v_epoch::text else gen_random_uuid()::text end,
            p_account, p_account);
  return v_epoch;
end $$;

-- Ask for a code; the same answer for every number. Taps of one phone in a minute are one code. A number gets one code a
-- minute, five codes and ten wrong tries a day, a phone ten codes a day. The whole app sends p_daily a day; after that a new
-- number gets this same answer and no SMS, and a number with an account goes on for 5,000 more. closed says which stop this
-- call reached, once each. The review phone passes no message: nothing is sent, and only the counts of tries and of its phone hold.
create function app.code_start(p_id uuid, p_key integer, p_phones bytea[], p_sealed text, p_device bytea, p_code bytea,
  p_purpose text, p_message text, p_daily integer)
returns table (challenge_id uuid, resend_after_s integer, limited_s integer, closed text)
language plpgsql security definer set search_path = '' as $$
declare v_account uuid; v_over integer;
begin
  perform set_config('try.auth_op', 'code_start', true);
  perform pg_advisory_xact_lock(hashtextextended(encode(p_phones[1], 'hex'), 26));
  perform pg_advisory_xact_lock(hashtextextended(encode(p_device, 'hex'), 27));  -- always after the number's
  select c.id, ceil(extract(epoch from c.created_at + interval '1 minute' - now())) into challenge_id, resend_after_s
    from app.otp_challenges c where c.phone_hash = p_phones[1] and c.device_hash = p_device and c.purpose = p_purpose
     and c.state = 'sent' and c.expires_at > now() and c.created_at > now() - interval '1 minute'
   order by c.created_at desc limit 1;
  if challenge_id is null then
    select ceil(extract(epoch from max(l.opens) - now())) into limited_s from (
      select max(c.created_at) + interval '1 minute' as opens from app.otp_challenges c
       where c.phone_hash = p_phones[1] and c.created_at > now() - interval '1 minute' and p_message is not null
      union all
      select min(c.created_at) + interval '1 day' from app.otp_challenges c
       where c.phone_hash = p_phones[1] and c.created_at > now() - interval '1 day'
      having count(*) >= 5 and p_message is not null or sum(c.tries) >= 10
      union all
      select min(c.created_at) + interval '1 day' from app.otp_challenges c
       where c.device_hash = p_device and c.created_at > now() - interval '1 day' having count(*) >= 10) l;
  end if;
  if challenge_id is null and limited_s is null then
    -- Waits for a number change that is under way, and then no longer finds the account.
    select a.id into v_account from app.accounts a where a.phone_hash = any (p_phones) for key share;
    insert into app.otp_challenges (id, account_id, phone_key, phone_hash, phone_sealed, device_hash, purpose, code_hash)
      values (p_id, v_account, p_key, p_phones[1], p_sealed, p_device, p_purpose, p_code);
    challenge_id := p_id; resend_after_s := 60;
    if p_message is not null then
      insert into app.sms_days as d (day, sent) values (current_date, 1)
        on conflict (day) do update set sent = d.sent + 1 where d.sent < p_daily + case when v_account is null then 0 else 5000 end
        returning d.sent - p_daily into v_over;
    end if;
    if v_over is not null then
      insert into app.outbox_events (topic, payload, op_key, subject_id)
        values ('code.send', jsonb_build_object('sealed', p_message), 'code.send:' || p_id, p_id);
      closed := case v_over when 0 then 'new numbers' when 5000 then 'every number' end;
    end if;
  end if;
  perform set_config('try.auth_op', '', true);
  return next;
end $$;

-- Enter a code: 'wrong' with the tries left, 'gone' for anything that cannot work any more, or whether the number has an
-- account. A right code is spent here; the challenge is then the proof for its one purpose, for ten minutes, on this phone.
-- A new number that already has an account looks like a wrong code. After ten wrong codes a day no code of a number is looked
-- at. alarm: this is the 301st wrong code of an address in an hour, over all numbers.
create function app.code_verify(p_id uuid, p_device bytea, p_codes bytea[], p_address text)
returns table (outcome text, tries_left integer, alarm boolean)
language plpgsql security definer set search_path = '' as $$
declare c app.otp_challenges; v_number bytea; v_wrong integer;
begin
  perform set_config('try.auth_op', 'code_verify', true);
  select x.phone_hash into v_number from app.otp_challenges x where x.id = p_id and x.device_hash = p_device;
  perform pg_advisory_xact_lock(hashtextextended(encode(v_number, 'hex'), 26));
  select sum(x.tries) into v_wrong from app.otp_challenges x where x.phone_hash = v_number and x.created_at > now() - interval '1 day';
  select * into c from app.otp_challenges x where x.id = p_id and x.device_hash = p_device and x.state = 'sent'
    and x.tries < 5 and x.expires_at > now() and v_wrong < 10 for update;
  if c.id is null then
    outcome := 'gone';
  elsif c.code_hash <> all (p_codes) or (c.purpose = 'new_number' and c.account_id is not null) then
    update app.otp_challenges x set tries = x.tries + 1 where x.id = p_id;
    outcome := 'wrong'; tries_left := least(4 - c.tries, 9 - v_wrong);
    if app.count_hour('codes:' || p_address) > 300 then alarm := app.first_this_hour('codes:' || p_address); end if;
  else
    update app.otp_challenges x set state = 'verified', expires_at = now() + interval '10 minutes' where x.id = p_id;
    outcome := case when c.account_id is null then 'new' else 'existing' end;
  end if;
  perform set_config('try.auth_op', '', true);
  return next;
end $$;

-- Asked before a new PIN is hashed: is this phone's challenge verified, or was it used already? No row: neither. known: the
-- number has an account. extra_proof: nobody used it for 90 days and this phone is not known to it, so the number may have a new owner.
create function app.code_proof(p_id uuid, p_device bytea)
returns table (purpose text, state text, phone_sealed text, known boolean, extra_proof boolean)
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('try.auth_op', 'code_proof', true);
  return query select c.purpose, c.state, c.phone_sealed, a.id is not null, coalesce(a.last_used_on < current_date - 90
      and not exists (select from app.bound_phones b where b.device_hash = p_device and b.account_id = a.id), false)
    from app.otp_challenges c left join app.accounts a on a.id = c.account_id
   where c.id = p_id and c.device_hash = p_device and (c.state = 'used' or c.state = 'verified' and c.expires_at > now());
  perform set_config('try.auth_op', '', true);
end $$;

-- A birth date under 18 closes sign-up for that number for 24 hours, whatever date comes next. NULL: go on.
create function app.age_wait(p_id uuid, p_adult boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_number bytea; v_since timestamptz;
begin
  perform set_config('try.auth_op', 'age_wait', true);
  select c.phone_hash into v_number from app.otp_challenges c where c.id = p_id;
  perform pg_advisory_xact_lock(hashtextextended(encode(v_number, 'hex'), 26));
  select max(c.age_refused_at) into v_since from app.otp_challenges c
    where c.phone_hash = v_number and c.age_refused_at > now() - interval '1 day';
  if v_since is null and not p_adult then
    update app.otp_challenges c set age_refused_at = now() where c.id = p_id returning c.age_refused_at into v_since;
  end if;
  perform set_config('try.auth_op', '', true);
  return ceil(extract(epoch from v_since + interval '1 day' - now()));
end $$;

-- Make the account. 'gone' when the code no longer counts, 'exists' when the number has one by now: the code then names it, so
-- it signs in, and the next sign-up is answered without a hash.
create function app.sign_up(p_challenge uuid, p_device bytea, p_pin text, p_terms text, p_token bytea, p_shared boolean, p_label text)
returns table (outcome text, account_id uuid, session_id uuid, generation bigint, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare c app.otp_challenges; v_id uuid;
begin
  perform set_config('try.auth_op', 'sign_in', true);
  select * into c from app.otp_challenges x where x.id = p_challenge and x.device_hash = p_device and x.purpose = 'sign_in'
    and x.state = 'verified' and x.expires_at > now() for update;
  if c.id is not null and c.account_id is null then
    insert into app.accounts (phone_key, phone_hash, phone_sealed, pin_hash, age_declared_at, terms_version)
      values (c.phone_key, c.phone_hash, c.phone_sealed, p_pin, now(), p_terms) on conflict (phone_hash) do nothing
      returning id into v_id;
  end if;
  if v_id is null then
    update app.otp_challenges x set account_id = a.id from app.accounts a where x.id = c.id and a.phone_hash = c.phone_hash;
    outcome := case when c.id is null then 'gone' else 'exists' end;
    return next;
  else
    update app.otp_challenges x set state = 'used' where x.id = p_challenge;
    insert into app.session_epochs (actor_id, epoch) values (v_id, 1);
    insert into app.outbox_events (topic, op_key, actor_id, subject_id)
      values ('account.created', 'account.created:' || v_id, v_id, v_id);
    return query select 'created', v_id, s.* from app.open_session(v_id, p_device, p_token, p_shared, p_label) s;
  end if;
  perform set_config('try.auth_op', '', true);
end $$;

-- How long a path is locked after so many locks before this one.
create function app.lock_time(p_before integer) returns interval language sql immutable set search_path = '' as $$
  select least(interval '15 minutes' * 2 ^ least(p_before, 7), interval '1 day')
$$;

-- Count a PIN try, then hand out the hash to compare with: parallel guesses cannot pass five. The fifth wrong try in a row
-- locks its path for 15 minutes, then 30, 60 … up to a day. A path also stops at 60 tries an hour, right ones too, a phone at
-- 20 wrong ones over all numbers, an address at 3,000; a try that is refused counts no further. alarm: the address passed 300,
-- once an hour. No row: nothing allows a try.
create function app.pin_try(p_challenge uuid, p_phones bytea[], p_device bytea, p_session uuid, p_address text)
returns table (account_id uuid, pin_hash text, phone_sealed text, tries_left integer, wait_s integer, alarm boolean)
language plpgsql security definer set search_path = '' as $$
declare p record; v_address integer;
begin
  perform set_config('try.auth_op', 'pin_try', true);
  select * into p from app.pin_proof(p_challenge, p_phones, p_device, p_session);
  if p.account_id is not null then
    account_id := p.account_id; phone_sealed := p.phone_sealed;
    -- One order for every try, path then phone then address, so two tries never wait for each other.
    insert into app.pin_tries as t (key) values (p.path) on conflict (key) do update set key = excluded.key
      returning case when t.locked_until > now()  -- a call that began before the lock has an older now(): never more than the lock
        then ceil(extract(epoch from least(t.locked_until - now(), app.lock_time(t.strikes - 1)))) end into wait_s;
    if wait_s is null then
      wait_s := 3600;
      if app.count_hour('checks:' || p.path) <= 60 then
        if app.count_hour('device:' || coalesce(encode(p_device, 'hex'), p_session::text)) <= 20 then
          v_address := app.count_hour('address:' || p_address);
          if v_address > 300 then alarm := app.first_this_hour('address:' || p_address); end if;
        end if;
      end if;
      if v_address <= 3000 then
        wait_s := null;
        update app.pin_tries t set failures = t.failures % 5 + 1, strikes = t.strikes + (t.failures = 4)::integer,
            locked_until = case when t.failures = 4 then now() + app.lock_time(t.strikes) end
          where t.key = p.path returning 5 - t.failures into tries_left;
        pin_hash := p.pin_hash;
      end if;
    end if;
    return next;
  end if;
  perform set_config('try.auth_op', '', true);
end $$;

-- The PIN was right: its path starts again, and the hour of this phone and address gets every try of the path back. What a
-- lock took counts only when the path began in this hour.
create function app.pin_right(p_path text, p_device text, p_address text) returns void
language plpgsql set search_path = '' as $$
declare n integer;
begin
  delete from app.pin_tries t where t.key = p_path
    returning case when t.since > now() - interval '1 hour' then 5 * t.strikes + t.failures % 5 else t.failures end into n;
  n := greatest(n, 1);
  delete from app.pin_tries t where t.key = 'device:' || p_device and t.failures <= n;
  update app.pin_tries t set failures = t.failures - n where t.key = 'device:' || p_device;
  update app.pin_tries t set failures = greatest(t.failures - n, 0) where t.key = 'address:' || p_address;
end $$;

-- Open the session. The proof is read again and a code is spent. p_compared is the hash the PIN matched: when the account holds
-- another one by now the PIN was changed meanwhile, and the row names no session. The last four are today's form of the number
-- and PIN, given when they were made with another secret; otherwise null.
create function app.pin_passed(p_challenge uuid, p_phones bytea[], p_device bytea, p_address text, p_compared text, p_token bytea,
  p_shared boolean, p_label text, p_key integer, p_hash bytea, p_sealed text, p_pin text)
returns table (account_id uuid, session_id uuid, generation bigint, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare p record;
begin
  perform set_config('try.auth_op', 'pin_passed', true);
  select * into p from app.pin_proof(p_challenge, p_phones, p_device, null);
  perform from app.accounts a where a.id = p.account_id for no key update;
  perform from app.otp_challenges c where c.id = p_challenge for update;
  select * into p from app.pin_proof(p_challenge, p_phones, p_device, null);
  if p.pin_hash <> p_compared then
    account_id := p.account_id;
    return next;
  elsif p.account_id is not null then
    update app.otp_challenges c set state = 'used' where c.id = p_challenge;
    perform app.pin_right(p.path, encode(p_device, 'hex'), p_address);
    update app.accounts a set phone_key = p_key, phone_hash = p_hash, phone_sealed = p_sealed, pin_hash = p_pin
      where a.id = p.account_id and p_key is not null;
    return query select p.account_id, s.* from app.open_session(p.account_id, p_device, p_token, p_shared, p_label) s;
  end if;
  perform set_config('try.auth_op', '', true);
end $$;

-- Forgot PIN, on any phone, after its code. The same challenge then signs in once with the new PIN. False: not allowed.
create function app.pin_reset(p_challenge uuid, p_device bytea, p_pin text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform set_config('try.auth_op', 'pin_reset', true);
  perform from app.accounts a where a.id = (select c.account_id from app.otp_challenges c where c.id = p_challenge and c.device_hash = p_device)
    for no key update;
  update app.otp_challenges c set purpose = 'after_reset' from app.accounts a
    where c.id = p_challenge and c.device_hash = p_device and c.purpose = 'pin_reset' and c.state = 'verified'
      and c.expires_at > now() and a.id = c.account_id and a.status = 'active' returning a.id into v_id;
  if v_id is not null then
    perform set_config('try.actor_id', v_id::text, true), set_config('try.session_epoch', e.epoch::text, true)
      from app.session_epochs e where e.actor_id = v_id;
    perform app.paths_end(v_id, null), app.pin_write(v_id, p_pin, null, null);
    perform set_config('try.actor_id', '', true), set_config('try.session_epoch', '', true);
    update app.accounts a set pin_reset_at = now() where a.id = v_id;
    update app.otp_challenges c set expires_at = now() + interval '10 minutes' where c.id = p_challenge;
  end if;
  perform set_config('try.auth_op', '', true);
  return v_id is not null;
end $$;

-- The same reset again, because its answer was lost, with the PIN that is stored: its try is given back. False: the PIN was
-- changed since it was compared.
create function app.pin_again(p_challenge uuid, p_device bytea, p_address text, p_compared text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare p record;
begin
  perform set_config('try.auth_op', 'pin_again', true);
  select * into p from app.pin_proof(p_challenge, null, p_device, null);
  if p.pin_hash = p_compared then perform app.pin_right(p.path, encode(p_device, 'hex'), p_address); end if;
  perform set_config('try.auth_op', '', true);
  return coalesce(p.pin_hash = p_compared, false);
end $$;

-- A verified new number for the locked account. The old number is told, from its own sealed form, and its codes end. NULL: the
-- code no longer counts, or somebody joined with that number in the meantime and keeps it.
create function app.number_write(p_account uuid, p_device bytea, p_old text, p_challenge uuid) returns bigint
language plpgsql set search_path = '' as $$
declare c app.otp_challenges;
begin
  update app.otp_challenges x set state = 'used' where x.id = p_challenge and x.device_hash = p_device
    and x.purpose = 'new_number' and x.state = 'verified' and x.expires_at > now()
    and not exists (select from app.accounts a where a.id = p_account and a.pin_reset_at > now() - interval '1 day')
    returning * into c;
  update app.accounts a set phone_key = c.phone_key, phone_hash = c.phone_hash, phone_sealed = c.phone_sealed
    where a.id = p_account and c.id is not null;
  if not found then return null; end if;
  perform app.codes_end(p_account);
  insert into app.outbox_events (topic, payload, op_key, actor_id, subject_id)
    values ('number.changed', jsonb_build_object('sealed', p_old), 'number.changed:' || c.id, p_account, p_account);
  return app.session_epoch();
exception when unique_violation then
  return null;
end $$;

-- Signed in, after the right PIN: a new PIN (p_pin; p_only as in pin_write) or a new number (p_challenge). This session stays.
-- 0: the PIN is no longer the one that was compared. NULL: not allowed.
create function app.account_change(p_session uuid, p_address text, p_compared text, p_pin text, p_challenge uuid, p_only uuid) returns bigint
language plpgsql security definer set search_path = '' as $$
declare p record; v_epoch bigint;
begin
  perform set_config('try.auth_op', 'account_change', true);
  perform from app.accounts a where a.id = app.actor_id() for no key update;
  select x.*, s.device_hash as device into p from app.pin_proof(null, null, null, p_session) x join app.sessions s on s.id = p_session;
  if p.pin_hash <> p_compared then
    v_epoch := 0;
  elsif p.account_id is not null then
    if p_pin is not null then perform app.paths_end(p.account_id, p.path); end if;
    perform app.pin_right(p.path, p_session::text, p_address);
    v_epoch := case when p_pin is null then app.number_write(p.account_id, p.device, p.phone_sealed, p_challenge)
      else app.pin_write(p.account_id, p_pin, p_session, p_only) end;
  end if;
  perform set_config('try.auth_op', '', true);
  return v_epoch;
end $$;

-- Run by the API once an hour, again while it returns 500: what no limit counts any more, and sessions that ended a month ago.
-- Each step takes at most 500 rows in the order of one index, so a call stays far inside the time limit of its role.
create function app.sweep_sign_in() returns integer language plpgsql security definer set search_path = '' as $$
declare n integer; most integer := 0;
begin
  perform set_config('try.auth_op', 'sweep_sign_in', true);
  delete from app.otp_challenges c using (select x.id from app.otp_challenges x where x.expires_at < now() - interval '1 day'
    order by x.expires_at limit 500 for update skip locked) old where c.id = old.id;
  get diagnostics n = row_count; most := greatest(most, n);
  delete from app.pin_tries t using (select x.key from app.pin_tries x where x.since < now() - interval '30 days'
    order by x.since limit 500 for update skip locked) old where t.key = old.key;
  get diagnostics n = row_count; most := greatest(most, n);
  delete from app.sessions s using (select x.id from app.sessions x where x.expires_at < now() - interval '30 days'
    order by x.expires_at limit 500 for update skip locked) old where s.id = old.id;
  get diagnostics n = row_count; most := greatest(most, n);
  delete from app.sessions s using (select x.id from app.sessions x where x.revoked_at < now() - interval '30 days'
    order by x.revoked_at limit 500 for update skip locked) old where s.id = old.id;
  get diagnostics n = row_count; most := greatest(most, n);
  delete from app.sms_days d where d.day < current_date - 30;
  perform set_config('try.auth_op', '', true);
  return most;
end $$;

grant create on schema app to auth_admin;  -- ALTER … OWNER needs it at that moment only
do $$ declare f record; begin
  for f in select p.oid::regprocedure as signature, p.proname = any (inner_steps) as inner_step
    from pg_proc p, (select array['pin_proof', 'open_session', 'codes_end', 'count_hour', 'first_this_hour', 'paths_end', 'lock_time', 'pin_write', 'pin_right', 'number_write']) i(inner_steps)
   where p.pronamespace = 'app'::regnamespace and p.proname = any (inner_steps || array['code_start', 'code_verify', 'code_proof',
     'age_wait', 'sign_up', 'pin_try', 'pin_passed', 'pin_reset', 'pin_again', 'account_change', 'sweep_sign_in']) loop
    execute format('revoke all on function %s from public', f.signature);
    execute format('alter function %s owner to auth_admin', f.signature);
    if not f.inner_step then execute format('grant execute on function %s to app_user', f.signature); end if;
  end loop;
end $$;
revoke create on schema app from auth_admin;
