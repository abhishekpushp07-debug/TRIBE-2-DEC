alter table app.data_map no force row level security;
delete from app.data_map where relation in ('alert_settings', 'push_people', 'push_sends');
alter table app.data_map force row level security;
revoke select on app.viewer_places from app_worker;
alter table app.devices
  add column pushed_on date,
  add column pushed    uuid[] not null default '{}' check (cardinality(pushed) <= 3),
  add column owed      uuid[] not null default '{}' check (cardinality(owed) <= 3),
  add column owed_at   timestamptz,
  add check ((owed_at is null) = (cardinality(owed) = 0));
create index devices_owed_idx on app.devices (owed_at) where owed_at is not null;
create function app.quiet_until(p_zone text, p_now timestamptz) returns timestamptz language sql volatile set search_path = '' as $$
  select case when extract(hour from x.here) >= 23 or extract(hour from x.here) < 8
    then (date_trunc('day', x.here + interval '1 hour') + interval '8 hours') at time zone p_zone + random() * interval '30 minutes' end
  from (select p_now at time zone p_zone as here) x $$;
create function app.push_fit(d app.devices, p_episode uuid, p_at timestamptz) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.episodes e join app.dramas m on m.id = e.drama_id join app.releases r on r.episode_id = e.id
      where e.id = p_episode and e.state = 'published' and not e.held and m.state = 'published' and not m.held and r.released_at > p_at - interval '1 day'
        and coalesce((select k.alerts from app.marks k where k.account_id = d.account_id and k.target_id = m.id and k.kind = 'follow'),
          (select k.alerts from app.marks k where k.account_id = d.account_id and k.target_id = m.channel_id and k.kind = 'follow'), 'none') <> 'none'
        and not exists (select from app.blocks b where b.owner_id = d.account_id and b.account_id = m.owner_id)
        and case when m.id = any (d.pushed) and d.pushed_on >= (r.released_at at time zone d.zone)::date then p_episode = any (d.owed)
          else d.pushed_on is distinct from (p_at at time zone d.zone)::date or cardinality(d.pushed) < 3 end)
    and app.phone_live(d) $$;
create function app.owe(p_owed uuid[], p_episode uuid) returns uuid[] language sql stable set search_path = '' as $$
  select array(select x.id from (select o.id, o.n from unnest(p_owed) with ordinality o(id, n) join app.episodes e on e.id = o.id
      where e.drama_id <> (select drama_id from app.episodes where id = p_episode) order by o.n desc limit 2) x order by x.n) || p_episode $$;
revoke all on function app.quiet_until(text, timestamptz), app.push_fit(app.devices, uuid, timestamptz), app.owe(uuid[], uuid) from public;
grant execute on function app.quiet_until(text, timestamptz), app.push_fit(app.devices, uuid, timestamptz), app.owe(uuid[], uuid) to app_worker;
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
drop trigger devices_line_again on app.devices;
drop trigger devices_line on app.devices;
drop trigger inbox_rings on app.inbox;
delete from app.inbox where kind in ('premiere', 'sign_in');
alter table app.inbox drop constraint inbox_ends_check, drop constraint inbox_kind_check, drop constraint inbox_check1,
  add constraint inbox_kind_check check (kind in ('reply', 'mention', 'heart', 'strike', 'decision', 'held', 'failed')),
  add constraint inbox_check1 check ((kind in ('held', 'failed')) = (episode_id is not null));
drop index app.marks_follows_idx;
alter table app.push_control drop column day_limit;
drop function app.push_data(uuid[], text), app.watched_lately(uuid, uuid, timestamptz), app.push_item(uuid, uuid), app.push_hours(uuid[], timestamptz),
  app.line_after(app.alert_settings, text, timestamptz), app.is_quiet(app.alert_settings, time), app.alert_choice(uuid), app.ring_entry();
drop table app.push_days, app.push_sends, app.push_people, app.alert_settings;
drop function app.line_again();
