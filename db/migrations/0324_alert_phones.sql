-- VD-816, VD-821 · One address for each phone, an id that changes with the person, and a creator's entry when an episode is out.
-- Where a session's phone was seen before, whoever was signed in on it then.
create index sessions_phone_idx on app.sessions (device_hash);
create policy sessions_phone on app.sessions for select to owner_migrator using (session_user = 'app_user');

-- As in 0033, with two changes: every older address of this phone goes, also one of the person before, who may have signed out
-- without a network; and the phone gets another id with another person, so that it can tell an alert for the one from the other's.
create or replace function app.keep_device(p_account uuid, p_session uuid, p_hash bytea, p_sealed text, p_key text, p_zone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_here uuid[];
begin
  if p_account is null or p_account is distinct from app.actor_id() then raise exception 'not the caller' using errcode = '42501'; end if;
  perform now() at time zone p_zone;                                      -- 22023 when there is no such zone
  v_here := array(select s.id from app.sessions s where s.device_hash = (select x.device_hash from app.sessions x where x.id = p_session));
  perform from app.devices where account_id = p_account or token_hash = p_hash or session_id = any (v_here) order by id for update;  -- in the order the push pages lock them
  -- A new address of the same phone keeps the count of its day and what it still waits for, for the same person.
  with old as (delete from app.devices where session_id = any (v_here) and token_hash <> p_hash returning account_id, pushed_on, pushed, owed, owed_at)
  insert into app.devices as d (account_id, session_id, token_hash, token_sealed, key_id, zone, pushed_on, pushed, owed, owed_at)
    select p_account, p_session, p_hash, p_sealed, p_key, p_zone, o.pushed_on, coalesce(o.pushed, '{}'), coalesce(o.owed, '{}'), o.owed_at
      from (select) one left join (select * from old where old.account_id = p_account order by pushed_on desc nulls last limit 1) o on true
    on conflict (token_hash) do update set (id, account_id, session_id, token_sealed, key_id, zone, seen_at, pushed_on, pushed, owed, owed_at)
      = (select case when same then d.id else excluded.id end, excluded.account_id, excluded.session_id, excluded.token_sealed, excluded.key_id, excluded.zone,
          now(), case when same then d.pushed_on end, case when same then d.pushed else '{}' end, case when same then d.owed else '{}' end, case when same then d.owed_at end
        from (select d.account_id = excluded.account_id as same) x)
    returning id into v_id;
  delete from app.devices where account_id = p_account and id in (select id from app.devices where account_id = p_account order by seen_at desc, id desc offset 10);
  return v_id;
end $$;

-- An episode that is out for the first time is news for its creator too. The entry rings on no phone: he reads it in the app.
alter table app.inbox drop constraint inbox_kind_check, drop constraint inbox_check1,
  add constraint inbox_kind_check check (kind in ('reply', 'mention', 'heart', 'strike', 'decision', 'live', 'held', 'failed')),
  add constraint inbox_check1 check ((kind in ('live', 'held', 'failed')) = (episode_id is not null));
create function app.note_live() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app.inbox (account_id, kind, event_key, episode_id)
    select d.owner_id, 'live', 'live:' || new.episode_id, new.episode_id from app.dramas d
    where d.id = new.drama_id and session_user in ('app_user', 'app_worker')  -- as inbox_note (0033)
    on conflict do nothing;
  return null;
end $$;
revoke all on function app.note_live() from public;
create trigger release_told after insert on app.releases for each row execute function app.note_live();
