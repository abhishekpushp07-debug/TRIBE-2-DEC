-- Back to one address for each session (0033), and no entry when an episode is out.
drop trigger release_told on app.releases;
drop function app.note_live();
alter table app.inbox no force row level security;
delete from app.inbox where kind = 'live';
alter table app.inbox force row level security;
alter table app.inbox drop constraint inbox_kind_check, drop constraint inbox_check1,
  add constraint inbox_kind_check check (kind in ('reply', 'mention', 'heart', 'strike', 'decision', 'held', 'failed')),
  add constraint inbox_check1 check ((kind in ('held', 'failed')) = (episode_id is not null));
create or replace function app.keep_device(p_account uuid, p_session uuid, p_hash bytea, p_sealed text, p_key text, p_zone text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_account is null or p_account is distinct from app.actor_id() then raise exception 'not the caller' using errcode = '42501'; end if;
  perform now() at time zone p_zone;                                      -- 22023 when there is no such zone
  perform from app.devices where account_id = p_account or token_hash = p_hash order by id for update;  -- in the order the push pages lock them
  -- A new address of the same phone keeps the count of its day and what it still waits for.
  with old as (delete from app.devices where session_id = p_session and account_id = p_account and token_hash <> p_hash returning pushed_on, pushed, owed, owed_at)
  insert into app.devices as d (account_id, session_id, token_hash, token_sealed, key_id, zone, pushed_on, pushed, owed, owed_at)
    select p_account, p_session, p_hash, p_sealed, p_key, p_zone, o.pushed_on, coalesce(o.pushed, '{}'), coalesce(o.owed, '{}'), o.owed_at
      from (select) one left join (select * from old order by pushed_on desc nulls last limit 1) o on true
    on conflict (token_hash) do update set account_id = excluded.account_id, session_id = excluded.session_id, token_sealed = excluded.token_sealed,
      key_id = excluded.key_id, zone = excluded.zone, seen_at = now(),
      owed = case when d.account_id = excluded.account_id then d.owed else '{}' end, owed_at = case when d.account_id = excluded.account_id then d.owed_at end
    returning id into v_id;
  delete from app.devices where account_id = p_account and id in (select id from app.devices where account_id = p_account order by seen_at desc, id desc offset 10);
  return v_id;
end $$;
drop policy sessions_phone on app.sessions;
drop index app.sessions_phone_idx;
