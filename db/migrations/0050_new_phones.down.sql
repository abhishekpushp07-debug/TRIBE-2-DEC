-- Back to 0027: an address counts the wrong PINs of all phones, raises an alarm at 300 and closes at 3,000 an hour.
drop function app.pin_missed(uuid, text);
drop function app.pin_try(uuid, bytea[], bytea, uuid, text);
create or replace function app.pin_proof(p_challenge uuid, p_phones bytea[], p_device bytea, p_session uuid)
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
create or replace function app.pin_right(p_path text, p_device text, p_address text) returns void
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
create or replace function app.pin_again(p_challenge uuid, p_device bytea, p_address text, p_compared text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare p record;
begin
  perform set_config('try.auth_op', 'pin_again', true);
  select * into p from app.pin_proof(p_challenge, null, p_device, null);
  if p.pin_hash = p_compared then perform app.pin_right(p.path, encode(p_device, 'hex'), p_address); end if;
  perform set_config('try.auth_op', '', true);
  return coalesce(p.pin_hash = p_compared, false);
end $$;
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
drop function app.count_address(text, integer);
alter table app.pin_tries drop column hits;

grant create on schema app to auth_admin;
revoke all on function app.pin_try(uuid, bytea[], bytea, uuid, text) from public;
alter function app.pin_try(uuid, bytea[], bytea, uuid, text) owner to auth_admin;
grant execute on function app.pin_try(uuid, bytea[], bytea, uuid, text) to app_user;
revoke create on schema app from auth_admin;
