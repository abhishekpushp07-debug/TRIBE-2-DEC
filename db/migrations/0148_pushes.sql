-- VD-520, VD-521 · A person's alerts: the hours he chose, three pushes a day, and one message for all that waited.
-- Until now each phone counted its own day (0033). From here on the person has the count: app.push_people keeps what rang today and
-- what waits for his next line, app.push_sends the messages no supplier has confirmed yet.

-- What one person chose. No row: app.alert_choice() says what holds.
create table app.alert_settings (
  account_id  uuid primary key references app.accounts (id) on delete cascade,
  hours       text not null check (hours in ('quiet', 'always', 'digest')),
  quiet_from  time not null,
  quiet_until time not null,                                              -- the same as quiet_from: no quiet hours
  digest_time time not null,
  off         text[] not null check (off <@ array['episode', 'premiere', 'reply', 'mention', 'heart'])
);
create table app.push_people (
  account_id uuid primary key references app.accounts (id) on delete cascade,
  day        date,                                                        -- his own day, which used and told are about
  used       smallint not null default 0 check (used between 0 and 3),
  told       uuid[] not null default '{}',                                -- the episodes that rang that day; a premiere he asked for up to twice
  waiting    uuid[] not null default '{}' check (cardinality(waiting) <= 200),  -- episodes and inbox entries, oldest first
  since      timestamptz,                                                 -- when the first of them began to wait
  line_at    timestamptz,                                                 -- when they go as one message; -infinity: work it out again
  check ((line_at is null) = (cardinality(waiting) = 0) and (line_at is null) = (since is null))
) with (fillfactor = 80);
create index push_people_line_idx on app.push_people (line_at) where line_at is not null;
create table app.push_sends (
  id         uuid primary key default uuidv7(),
  account_id uuid not null references app.accounts (id) on delete cascade,
  tag        text not null,                                               -- a phone shows one alert per tag, so a repeat is no second one
  items      uuid[] not null,
  loud       boolean not null,                                            -- rings at any hour
  took       uuid[] not null default '{}',                                -- phones that have it already, or must not get it
  ends_at    timestamptz not null,                                        -- of no use after this
  again_at   timestamptz not null                                         -- the next try, if nobody confirms it before
);
create index push_sends_account_idx on app.push_sends (account_id);
create index push_sends_again_idx on app.push_sends (again_at);
create table app.push_days (
  day     date primary key,                                               -- in India
  sent    bigint not null default 0,
  refused bigint not null default 0,                                      -- addresses the supplier no longer knew
  dropped bigint not null default 0,                                      -- alerts past their useful time
  full_at timestamptz                                                     -- when the limit of the day was reached
);
alter table app.push_control add column day_limit integer not null default 4000000 check (day_limit > 0);
create index marks_follows_idx on app.marks (account_id) where kind = 'follow';

-- Two kinds more. A premiere's entry rings at ring_at, a new sign-in on every phone but its own: its event_key is 'sign_in:<session>'.
alter table app.inbox drop constraint inbox_kind_check, drop constraint inbox_check1,
  add constraint inbox_kind_check check (kind in ('reply', 'mention', 'heart', 'strike', 'decision', 'held', 'failed', 'premiere', 'sign_in')),
  add constraint inbox_check1 check ((kind in ('held', 'failed', 'premiere')) = (episode_id is not null)),
  add constraint inbox_ends_check check (kind <> 'premiere' or due_at is not null);  -- a reminder is of no use after due_at
create function app.ring_entry() returns trigger language plpgsql set search_path = '' as $$
begin
  new.ring_at := new.created_at;
  return new;
end $$;
create trigger inbox_rings before insert on app.inbox for each row
  when (new.ring_at is null and new.kind in ('reply', 'mention', 'heart', 'sign_in')) execute function app.ring_entry();

create function app.alert_choice(p_account uuid) returns app.alert_settings language sql stable set search_path = '' as $$
  select coalesce((select s from app.alert_settings s where s.account_id = p_account),
    row(p_account, 'quiet', '23:00', '08:00', '20:30', '{}')::app.alert_settings) $$;
create function app.is_quiet(s app.alert_settings, p_here time) returns boolean language sql immutable set search_path = '' as $$
  select s.hours <> 'always' and s.quiet_from <> s.quiet_until and case when s.quiet_from < s.quiet_until
    then p_here >= s.quiet_from and p_here < s.quiet_until else p_here >= s.quiet_from or p_here < s.quiet_until end $$;
-- The next time a line may go: a digest at its own time; else 20:30, or the end of the quiet hours, spread over half an hour so
-- that the phones of a million people do not ring in one minute.
create function app.line_after(s app.alert_settings, p_zone text, p_at timestamptz) returns timestamptz language sql volatile set search_path = '' as $$
  select min((date_trunc('day', h.here) + t.clock + case when t.clock > h.here::time then interval '0' else interval '1 day' end) at time zone p_zone + t.spread)
  from (select p_at at time zone p_zone as here) h, lateral (values
      (s.digest_time, interval '0', s.hours = 'digest'),
      (time '20:30', interval '0', s.hours <> 'digest' and not app.is_quiet(s, '20:30')),
      (s.quiet_until, random() * interval '1790 seconds', s.hours = 'quiet' and s.quiet_from <> s.quiet_until)) t(clock, spread, holds)
  where t.holds $$;
-- The clock of each of these people who has a signed-in phone; the phone he used last decides for all of them. direct: an alert may
-- ring by itself now. line: his line may go now. places: how many may ring today; one is kept for a line that still comes today.
create function app.push_hours(p_people uuid[], p_now timestamptz) returns table (account_id uuid, zone text, chosen app.alert_settings, today date,
    quiet boolean, direct boolean, line boolean, line_at timestamptz, places integer) language sql volatile set search_path = '' as $$
  select p.id, d.zone, s, h.here::date, q.quiet, not q.quiet and s.hours <> 'digest',
    not q.quiet or (s.hours = 'digest' and h.here::time - s.digest_time between interval '0' and interval '1 hour'),
    n.line_at, case when (n.line_at at time zone d.zone)::date = h.here::date then 2 else 3 end
  from (select distinct unnest(p_people) as id) p
    cross join lateral (select d.zone from app.devices d where d.account_id = p.id and app.phone_live(d) order by d.seen_at desc limit 1) d
    cross join lateral app.alert_choice(p.id) s
    cross join lateral (select p_now at time zone d.zone as here) h
    cross join lateral (select app.is_quiet(s, h.here::time) as quiet) q
    cross join lateral (select app.line_after(s, d.zone, p_now) as line_at) n $$;
-- One thing that may ring for one person: a release, by its episode, or an entry of his inbox. wanted is read again for every push:
-- his yes to messages, the switch of the kind, the bell (the drama's before its channel's), no block, and that it still stands.
-- It is news for a day and a half, so that what waits for the line of the next day is still told; a premiere's reminder until due_at.
create function app.push_item(p_account uuid, p_item uuid) returns table (kind text, episode_id uuid, drama_id uuid, due_at timestamptz, ends_at timestamptz,
    wanted boolean)
  language sql stable set search_path = '' as $$
  select x.kind, e.id, m.id, x.due_at, x.ends_at, x.kind in ('sign_in', 'held', 'failed') or coalesce(
      app.may_use(p_account, 'messages') and not x.kind = any ((app.alert_choice(p_account)).off)
      and (c.id is null or c.state = 'shown') and e.state in ('scheduled', 'published') and not e.held and m.state in ('draft', 'published') and not m.held
      and not exists (select from app.blocks b where b.owner_id = p_account
        and b.account_id = case when c.id is null or x.kind = 'heart' then m.owner_id else c.account_id end)
      and case x.kind
        when 'episode' then e.state = 'published' and m.state = 'published' and coalesce(
          (select k.alerts from app.marks k where k.account_id = p_account and k.target_id = m.id and k.kind = 'follow'),
          (select k.alerts from app.marks k where k.account_id = p_account and k.target_id = m.channel_id and k.kind = 'follow'), 'none') <> 'none'
        when 'premiere' then exists (select from app.premieres p where p.episode_id = e.id)
        else true end, false)
  from (select 'episode' as kind, r.episode_id, null::uuid as comment_id, null::timestamptz as due_at, r.released_at + interval '36 hours' as ends_at
        from app.releases r where r.episode_id = p_item
      union all select i.kind, i.episode_id, i.comment_id, i.due_at, case i.kind when 'premiere' then i.due_at else i.created_at + interval '36 hours' end
        from app.inbox i where i.id = p_item and i.account_id = p_account) x
    left join app.comments c on c.id = x.comment_id
    left join app.episodes e on e.id = coalesce(x.episode_id, c.episode_id)
    left join app.dramas m on m.id = e.drama_id $$;
-- How many episodes of a drama he watched in the last four weeks. Without his yes to suggestions nobody looks (ruling 25).
create function app.watched_lately(p_account uuid, p_drama uuid, p_now timestamptz) returns bigint language sql stable set search_path = '' as $$
  select count(*) from app.episodes e join app.viewer_places w on w.viewer_id = p_account and w.episode_id = e.id
  where e.drama_id = p_drama and w.seq > extract(epoch from p_now - interval '28 days') * 1000 and app.may_use(p_account, 'suggestions') $$;
-- What a message tells: ids and names of public things, which the phone words in its own language. No person, no text of a comment.
create function app.push_data(p_items uuid[], p_edge text) returns jsonb language sql stable set search_path = '' as $$
  with x as (select w.n, coalesce(i.kind, 'episode') as kind, i.note, i.comment_id, m.id as drama_id, e.id as episode_id, e.number, e.release_at,
      jsonb_build_object('drama_id', m.id, 'episode_id', e.id, 'title', m.title, 'number', e.number,
        'cover', nullif(p_edge, '') || '/c/' || m.id || '/' || a.package || '/720.jpg') as named
    from unnest(p_items) with ordinality w(item, n) left join app.inbox i on i.id = w.item left join app.comments c on c.id = i.comment_id
      left join app.episodes e on e.id = coalesce(i.episode_id, c.episode_id, case when i.id is null then w.item end)
      left join app.dramas m on m.id = e.drama_id
      left join app.media_assets a on a.id = m.cover_id and a.state = 'ready' and m.rating is distinct from 'UA16')
  select case when count(*) > 1 then jsonb_build_object('kind', 'digest',
      'counts', (select jsonb_object_agg(k.kind, k.n) from (select kind, count(*) as n from x group by kind) k),
      'dramas', (select coalesce(jsonb_agg(d.named order by d.n), '[]') from (select o.named, o.n
        from (select distinct on (drama_id) named, n from x where kind = 'episode' order by drama_id, number desc) o order by o.n limit 3) d))
    else (array_agg(jsonb_build_object('kind', kind) || case
      when comment_id is not null then jsonb_build_object('drama_id', drama_id, 'episode_id', episode_id, 'comment_id', comment_id)
      when kind in ('held', 'failed') then named || jsonb_build_object('note', note)
      when kind = 'premiere' then named || jsonb_build_object('starts_at', release_at)
      when kind = 'episode' then named else '{}' end))[1] end
  from x $$;

-- Other hours, a new phone or another zone: the worker works the time of a waiting line out again.
create function app.line_again() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update app.push_people set line_at = '-infinity' where account_id = new.account_id and line_at is not null;
  return null;
end $$;
create trigger settings_line after insert or update on app.alert_settings for each row execute function app.line_again();
create trigger devices_line after insert on app.devices for each row execute function app.line_again();
create trigger devices_line_again after update of zone on app.devices for each row when (old.zone <> new.zone) execute function app.line_again();

-- As in 0033, without the count of the day that a phone kept.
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
drop function app.push_fit(app.devices, uuid, timestamptz), app.owe(uuid[], uuid), app.quiet_until(text, timestamptz);
alter table app.devices drop column pushed_on, drop column pushed, drop column owed, drop column owed_at;

do $$ declare t text; begin
  foreach t in array array['alert_settings', 'push_people', 'push_sends', 'push_days'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format('create policy %I on app.%I for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null)', t || '_worker', t);
    execute format('create policy %I on app.%I for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()))', t || '_erase', t);
  end loop;
end $$;
create policy alert_settings_own on app.alert_settings for all to app_user using (account_id = (select app.me())) with check (account_id = (select app.me()));
grant select, insert, update on app.alert_settings to app_user;
grant select on app.alert_settings, app.viewer_places to app_worker;
grant select, insert, update, delete on app.push_people, app.push_sends to app_worker;
grant select, insert, update on app.push_days to app_worker;
revoke all on function app.ring_entry(), app.line_again(), app.alert_choice(uuid), app.is_quiet(app.alert_settings, time), app.line_after(app.alert_settings, text, timestamptz),
  app.push_hours(uuid[], timestamptz), app.push_item(uuid, uuid), app.watched_lately(uuid, uuid, timestamptz), app.push_data(uuid[], text) from public;
grant execute on function app.alert_choice(uuid) to app_user;
grant execute on function app.alert_choice(uuid), app.is_quiet(app.alert_settings, time), app.line_after(app.alert_settings, text, timestamptz), app.push_hours(uuid[], timestamptz),
  app.push_item(uuid, uuid), app.watched_lately(uuid, uuid, timestamptz), app.push_data(uuid[], text) to app_worker;

alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, why, label, takes) values
  ('alert_settings', 'account_id = $1', 0, 'when and about what the phone may ring', 'Alert settings / सूचना की सेटिंग',
    'hours, quiet_from::text, quiet_until::text, digest_time::text, "off"'),
  ('push_people', 'account_id = $1', 0, 'what rang today and what waits', null, null),
  ('push_sends', 'account_id = $1', 0, 'alerts under way', null, null);
alter table app.data_map force row level security;
