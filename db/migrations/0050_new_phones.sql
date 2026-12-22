-- VD-121.06, ruling 59: a guesser is told from a crowd by the phone. Only what a phone that is new to a number does with its PIN
-- counts at its address, for one hour: failures are the wrong PINs there, hits the right ones and strikes the different numbers
-- that were missed, up to 200. The key 'missed:<address>:<account>' says that a number is among them.
alter table app.pin_tries add column hits integer not null default 0 check (hits >= 0);

-- As in 0027, but a phone that is bound to the number is known also when it comes with a code, so what strangers did to the
-- number, or to the address, never stops it. A path 'number:…' is now a new phone, and nothing else.
create or replace function app.pin_proof(p_challenge uuid, p_phones bytea[], p_device bytea, p_session uuid)
returns table (account_id uuid, path text, pin_hash text, phone_sealed text)
language sql stable set search_path = '' as $$
  select a.id, case when b.account_id is null then 'number:' || a.id else 'phone:' || a.id || ':' || encode(p_device, 'hex') end,
         a.pin_hash, a.phone_sealed
    from app.otp_challenges c join app.accounts a on a.id = c.account_id and a.status = 'active'
    left join app.bound_phones b on b.account_id = a.id and b.device_hash = p_device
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

-- One right PIN more (p_hits 1) or one wrong one (0) of a new phone at its address. Returns when the hour of this address began;
-- one that is over starts again, and a closed address when it opens.
create function app.count_address(p_address text, p_hits integer) returns timestamptz language sql set search_path = '' as $$
  delete from app.pin_tries t where t.key = 'address:' || p_address and t.since < now() - interval '1 hour'
    and (t.locked_until is null or t.locked_until < now());
  insert into app.pin_tries as t (key, hits, failures) values ('address:' || p_address, p_hits, 1 - p_hits)
    on conflict (key) do update set hits = t.hits + p_hits, failures = t.failures + 1 - p_hits
    returning t.since
$$;

-- Count a PIN try, then hand out the hash to compare with: parallel guesses cannot pass five. The fifth wrong try in a row
-- locks its path for 15 minutes, then 30, 60 … up to a day. A path also stops at 60 tries an hour, right ones too, and a phone at
-- 20 wrong ones over all numbers; a new phone waits while its address is closed. A try that is refused counts no further.
-- new_phone: the caller tells pin_missed of a wrong PIN. No row: nothing allows a try.
drop function app.pin_try(uuid, bytea[], bytea, uuid, text);
create function app.pin_try(p_challenge uuid, p_phones bytea[], p_device bytea, p_session uuid, p_address text)
returns table (account_id uuid, pin_hash text, phone_sealed text, tries_left integer, wait_s integer, new_phone boolean)
language plpgsql security definer set search_path = '' as $$
declare p record;
begin
  perform set_config('try.auth_op', 'pin_try', true);
  select * into p from app.pin_proof(p_challenge, p_phones, p_device, p_session);
  if p.account_id is not null then
    account_id := p.account_id; phone_sealed := p.phone_sealed; new_phone := p.path like 'number:%';
    -- One order for every try, path then phone, so two tries never wait for each other.
    insert into app.pin_tries as t (key) values (p.path) on conflict (key) do update set key = excluded.key
      returning case when t.locked_until > now()  -- a call that began before the lock has an older now(): never more than the lock
        then ceil(extract(epoch from least(t.locked_until - now(), app.lock_time(t.strikes - 1)))) end into wait_s;
    if wait_s is null and new_phone then
      select ceil(extract(epoch from t.locked_until - now())) into wait_s from app.pin_tries t
        where t.key = 'address:' || p_address and t.locked_until > now();
    end if;
    if wait_s is null then
      wait_s := 3600;
      if app.count_hour('checks:' || p.path) <= 60 then
        if app.count_hour('device:' || coalesce(encode(p_device, 'hex'), p_session::text)) <= 20 then
          wait_s := null;
          update app.pin_tries t set failures = t.failures % 5 + 1, strikes = t.strikes + (t.failures = 4)::integer,
              locked_until = case when t.failures = 4 then now() + app.lock_time(t.strikes) end
            where t.key = p.path returning 5 - t.failures into tries_left;
          pin_hash := p.pin_hash;
        end if;
      end if;
    end if;
    return next;
  end if;
  perform set_config('try.auth_op', '', true);
end $$;

-- The API compared the PIN of a new phone, and it was wrong. An address where such phones missed on 200 numbers in an hour, and
-- missed more often than they hit, is closed to them for an hour. True for the one miss that closes it.
create function app.pin_missed(p_account uuid, p_address text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_since timestamptz; v_closed boolean;
begin
  perform set_config('try.auth_op', 'pin_missed', true);
  v_since := app.count_address(p_address, 0);
  insert into app.pin_tries as t (key) values ('missed:' || p_address || ':' || p_account)
    on conflict (key) do update set since = now() where t.since < v_since;
  if found then
    update app.pin_tries t set strikes = least(t.strikes + 1, 200) where t.key = 'address:' || p_address;
  end if;
  update app.pin_tries t set locked_until = now() + interval '1 hour' where t.key = 'address:' || p_address
    and t.strikes = 200 and t.failures > t.hits and t.locked_until is null returning true into v_closed;
  perform set_config('try.auth_op', '', true);
  return coalesce(v_closed, false);
end $$;

-- The PIN was right: its path starts again, and the hour of this phone gets every try of the path back. What a lock took counts
-- only when the path began in this hour. A new phone is a hit at its address, unless that is null.
create or replace function app.pin_right(p_path text, p_device text, p_address text) returns void
language plpgsql set search_path = '' as $$
declare n integer;
begin
  delete from app.pin_tries t where t.key = p_path
    returning case when t.since > now() - interval '1 hour' then 5 * t.strikes + t.failures % 5 else t.failures end into n;
  n := greatest(n, 1);
  delete from app.pin_tries t where t.key = 'device:' || p_device and t.failures <= n;
  update app.pin_tries t set failures = t.failures - n where t.key = 'device:' || p_device;
  if p_path like 'number:%' and p_address is not null then perform app.count_address(p_address, 1); end if;
end $$;

-- As in 0027, but the same reset sent again is no hit: a guesser could send his own as often as he misses.
create or replace function app.pin_again(p_challenge uuid, p_device bytea, p_address text, p_compared text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare p record;
begin
  perform set_config('try.auth_op', 'pin_again', true);
  select * into p from app.pin_proof(p_challenge, null, p_device, null);
  if p.pin_hash = p_compared then perform app.pin_right(p.path, encode(p_device, 'hex'), null); end if;
  perform set_config('try.auth_op', '', true);
  return coalesce(p.pin_hash = p_compared, false);
end $$;

grant create on schema app to auth_admin;  -- ALTER … OWNER needs it at that moment only
revoke all on function app.count_address(text, integer), app.pin_missed(uuid, text),
  app.pin_try(uuid, bytea[], bytea, uuid, text) from public;
alter function app.count_address(text, integer) owner to auth_admin;
alter function app.pin_missed(uuid, text) owner to auth_admin;
alter function app.pin_try(uuid, bytea[], bytea, uuid, text) owner to auth_admin;
grant execute on function app.pin_missed(uuid, text), app.pin_try(uuid, bytea[], bytea, uuid, text) to app_user;
revoke create on schema app from auth_admin;
