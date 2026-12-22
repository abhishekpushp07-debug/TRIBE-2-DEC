-- Back to one address for each session (0148).
create or replace function app.keep_device(p_account uuid, p_session uuid, p_hash bytea, p_sealed text, p_key text, p_zone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_account is null or p_account is distinct from app.actor_id() then raise exception 'not the caller' using errcode = '42501'; end if;
  perform now() at time zone p_zone;                                      -- 22023 when there is no such zone
  perform from app.devices where account_id = p_account or token_hash = p_hash order by id for update;  -- two calls in one order
  -- A new address of the same phone is a new row, so a refusal of the old one that comes late meets nothing.
  delete from app.devices where session_id = p_session and account_id = p_account and token_hash <> p_hash;
  insert into app.devices as d (account_id, session_id, token_hash, token_sealed, key_id, zone) values (p_account, p_session, p_hash, p_sealed, p_key, p_zone)
    on conflict (token_hash) do update set account_id = excluded.account_id, session_id = excluded.session_id, token_sealed = excluded.token_sealed,
      key_id = excluded.key_id, zone = excluded.zone, seen_at = now()
    returning id into v_id;
  delete from app.devices where account_id = p_account and id in (select id from app.devices where account_id = p_account order by seen_at desc, id desc offset 10);
  return v_id;
end $$;
drop policy sessions_phone on app.sessions;
drop index app.sessions_phone_idx;
