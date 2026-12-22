-- VD-816.02, VD-816.03 · One address for each phone, and an id that changes with the person who holds the phone.
-- Where a phone was signed in before, whoever that was.
create index sessions_phone_idx on app.sessions (device_hash);
create policy sessions_phone on app.sessions for select to owner_migrator using (session_user = 'app_user');

-- As in 0148, with two changes. Every older address of this phone goes, also that of the person before, who may have signed out
-- without a network. And the same address in other hands is a new row: by its id the phone tells an alert for the one from the other's.
create or replace function app.keep_device(p_account uuid, p_session uuid, p_hash bytea, p_sealed text, p_key text, p_zone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_here uuid[];
begin
  if p_account is null or p_account is distinct from app.actor_id() then raise exception 'not the caller' using errcode = '42501'; end if;
  perform now() at time zone p_zone;                                      -- 22023 when there is no such zone
  v_here := array(select s.id from app.sessions s where s.device_hash =
    (select x.device_hash from app.sessions x where x.id = p_session and x.account_id = p_account));
  perform from app.devices where account_id = p_account or token_hash = p_hash or session_id = any (v_here) order by id for update;  -- two calls in one order
  -- A new address of the same phone is a new row, so a refusal of the old one that comes late meets nothing.
  delete from app.devices where token_hash = p_hash and account_id <> p_account or session_id = any (v_here) and token_hash <> p_hash;
  insert into app.devices as d (account_id, session_id, token_hash, token_sealed, key_id, zone) values (p_account, p_session, p_hash, p_sealed, p_key, p_zone)
    on conflict (token_hash) do update set account_id = excluded.account_id, session_id = excluded.session_id, token_sealed = excluded.token_sealed,
      key_id = excluded.key_id, zone = excluded.zone, seen_at = now()
    returning id into v_id;
  delete from app.devices where account_id = p_account and id in (select id from app.devices where account_id = p_account order by seen_at desc, id desc offset 10);
  return v_id;
end $$;
