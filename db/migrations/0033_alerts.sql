-- VD-518 to VD-521 · The inbox, one row per release for all followers, and the phones that get pushes.
-- An entry holds kinds and ids: the phone words it, and the comment's text is read from the comment while it is shown.
create table app.inbox (
  id         uuid primary key default uuidv7(),
  account_id uuid not null references app.accounts (id) on delete cascade,
  kind       text not null check (kind in ('reply', 'mention', 'heart', 'strike', 'decision', 'held', 'failed')),
  event_key  text not null check (length(event_key) between 3 and 100),   -- one entry per person and event
  comment_id uuid references app.comments (id) on delete cascade,
  episode_id uuid references app.episodes (id) on delete cascade,         -- held, failed: the creator's planned episode
  note       text not null default '' check (char_length(note) <= 500),   -- a strike's or decision's rule, or why a release is held or failed
  ring_at    timestamptz,                                                 -- when it rings on the phones; null: it does not, or it did
  due_at     timestamptz,                                                 -- the planned release; two hours around it the night does not count
  created_at timestamptz not null default now(),
  unique (account_id, event_key),
  check ((kind in ('reply', 'mention', 'heart')) = (comment_id is not null)),
  check ((kind in ('held', 'failed')) = (episode_id is not null))
);
create index inbox_page_idx on app.inbox (account_id, created_at desc, id desc);
create index inbox_comment_idx on app.inbox (comment_id);
create index inbox_episode_idx on app.inbox (episode_id);
create index inbox_ring_idx on app.inbox (ring_at) where ring_at is not null;
create index inbox_age_idx on app.inbox using brin (created_at);          -- the nightly end after 90 days
-- Everything up to this moment is read, entries and releases alike.
create table app.inbox_seen (
  account_id uuid primary key references app.accounts (id) on delete cascade,
  seen_at    timestamptz not null
);

-- A comment that shows tells its parent's writer and up to five people it names, over all its edits; a creator's heart tells the writer. Its key
-- makes any repeat, edit or second showing the same entry. Nothing passes between two people when one blocked the other.
create function app.note_comment() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app.inbox (account_id, kind, event_key, comment_id)
    select distinct on (x.account_id) x.account_id, x.kind, 'comment:' || new.id, new.id
    from (select p.account_id, 'reply' as kind from app.comments p where p.id = new.parent_id
      union all
      (select ch.owner_id, 'mention' from (select lower(m[1]) as handle, min(n) as place
            from regexp_matches(new.body, '(?:^|\W)@([a-zA-Z][a-zA-Z0-9_]{2,29})', 'g') with ordinality r(m, n) group by 1) said
          join app.handles h on h.handle = said.handle join app.channels ch on ch.id = h.channel_id and ch.state = 'active'
        where not exists (select from app.inbox i where i.account_id = ch.owner_id and i.event_key = 'comment:' || new.id)
        order by said.place limit greatest(0, 5 - (select count(*) from app.inbox i where i.comment_id = new.id and i.kind = 'mention')))) x
    where x.account_id <> new.account_id and not app.blocked_by(x.account_id, new.account_id) and not app.blocked_by(new.account_id, x.account_id)
    order by x.account_id, x.kind desc
    on conflict do nothing;
  if new.hearted and new.account_id <> new.owner_id and not app.blocked_by(new.account_id, new.owner_id) then
    insert into app.inbox (account_id, kind, event_key, comment_id) values (new.account_id, 'heart', 'heart:' || new.id, new.id) on conflict do nothing;
  end if;
  return null;
end $$;
revoke all on function app.note_comment() from public;
create trigger comment_noted after insert on app.comments for each row when (new.state = 'shown') execute function app.note_comment();
create trigger comment_noted_again after update on app.comments for each row
  when (new.state = 'shown' and (old.state, old.body, old.hearted) is distinct from (new.state, new.body, new.hearted)) execute function app.note_comment();

-- One row when an episode first becomes public, for the following feed, the alerts list and the pushes. Hiding, holding or
-- replacing it later makes no second one. push_* is where the walk through the followers stands (worker, push.ts).
create table app.releases (
  episode_id  uuid primary key references app.episodes (id) on delete cascade,
  drama_id    uuid not null references app.dramas (id) on delete cascade,
  released_at timestamptz not null default now(),
  push        text not null default 'waiting' check (push in ('waiting', 'sending', 'done', 'skipped')),
  push_day    date,                                                       -- the day in India its pushes began
  push_to     text not null default 'drama' check (push_to in ('drama', 'channel')),
  push_after  uuid,                                                       -- the last follower read
  paged_at    timestamptz
);
create index releases_drama_idx on app.releases (drama_id, released_at desc);
create index releases_push_idx on app.releases (paged_at nulls first, released_at) where push in ('waiting', 'sending');
create function app.note_release() returns trigger language plpgsql set search_path = '' as $$
begin
  insert into app.releases (episode_id, drama_id)
    select e.id, d.id from app.dramas d join app.episodes e on e.drama_id = d.id
    where d.state = 'published' and not d.held and e.state = 'published' and not e.held
      and case tg_table_name when 'episodes' then e.id = new.id else d.id = new.id end
    on conflict do nothing;
  return null;
end $$;
-- What was out before this table existed is no news, whatever is edited later. The owner reads the episodes for this one step only.
alter table app.episodes no force row level security;
insert into app.releases (episode_id, drama_id, released_at, push) select id, drama_id, published_at, 'done' from app.episodes where published_at is not null;
alter table app.episodes force row level security;
create trigger episode_released after insert or update on app.episodes for each row when (new.state = 'published' and not new.held) execute function app.note_release();
create trigger drama_released after update on app.dramas for each row
  when (new.state = 'published' and not new.held and (old.state <> 'published' or old.held)) execute function app.note_release();

-- A phone and the session signed in on it. Its push address is sealed; key_id names the key. pushed holds today's dramas in
-- the phone's own day, so three a day and one a drama need no other row. owed holds the
-- episodes not yet confirmed, oldest first, one a drama; at owed_at the next of them goes out.
create table app.devices (
  id           uuid primary key default uuidv7(),
  account_id   uuid not null references app.accounts (id) on delete cascade,
  session_id   uuid not null references app.sessions (id) on delete cascade,
  token_hash   bytea not null unique check (length(token_hash) = 32),
  token_sealed text not null check (length(token_sealed) <= 6000),
  key_id       text not null check (key_id ~ '^[0-9a-f]{8}$'),
  zone         text not null check (length(zone) <= 64),
  pushed_on    date,
  pushed       uuid[] not null default '{}' check (cardinality(pushed) <= 3),
  owed         uuid[] not null default '{}' check (cardinality(owed) <= 3),  -- no foreign key: a released episode is never deleted
  owed_at      timestamptz,
  seen_at      timestamptz not null default now(),
  check ((owed_at is null) = (cardinality(owed) = 0))
) with (fillfactor = 80);
create index devices_account_idx on app.devices (account_id);
create index devices_session_idx on app.devices (session_id);
create index devices_owed_idx on app.devices (owed_at) where owed_at is not null;
-- The one row staff and workers share: how many pushes at most leave in any one second, a stop for all, and the next moment.
create table app.push_control (
  only_one boolean primary key default true check (only_one),
  pace     integer not null default 1900 check (pace between 10 and 100000),
  stopped  boolean not null default false,
  free_at  timestamptz not null default '-infinity'
);
insert into app.push_control default values;

-- Whoever holds the phone's address holds the phone, so it moves to the account signed in now. A renewed address replaces
-- the session's old one, and an account keeps its ten newest phones.
create function app.keep_device(p_account uuid, p_session uuid, p_hash bytea, p_sealed text, p_key text, p_zone text) returns uuid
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
revoke all on function app.keep_device(uuid, uuid, bytea, text, text, text) from public;
grant execute on function app.keep_device(uuid, uuid, bytea, text, text, text) to app_user;

-- When a push may ring in the phone's own day: null for now, else the next morning, spread over half an hour.
create function app.quiet_until(p_zone text, p_now timestamptz) returns timestamptz language sql volatile set search_path = '' as $$
  select case when extract(hour from x.here) >= 23 or extract(hour from x.here) < 8
    then (date_trunc('day', x.here + interval '1 hour') + interval '8 hours') at time zone p_zone + random() * interval '30 minutes' end
  from (select p_now at time zone p_zone as here) x $$;
create function app.phone_live(d app.devices) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.sessions s join app.session_epochs g on g.actor_id = s.account_id and g.epoch = s.generation
    where s.id = d.session_id and s.revoked_at is null and s.expires_at > now()) $$;
-- Read again for every push: a live session, a public episode less than a day old, a bell that is on (the drama's choice before
-- its channel's), no block by the viewer, and room in the phone's day.
-- May this episode ring on this phone at p_at? A drama that rang since the episode came out only repeats the push it still owes.
create function app.push_fit(d app.devices, p_episode uuid, p_at timestamptz) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.episodes e join app.dramas m on m.id = e.drama_id join app.releases r on r.episode_id = e.id
      where e.id = p_episode and e.state = 'published' and not e.held and m.state = 'published' and not m.held and r.released_at > p_at - interval '1 day'
        and coalesce((select k.alerts from app.marks k where k.account_id = d.account_id and k.target_id = m.id and k.kind = 'follow'),
          (select k.alerts from app.marks k where k.account_id = d.account_id and k.target_id = m.channel_id and k.kind = 'follow'), 'none') <> 'none'
        and not exists (select from app.blocks b where b.owner_id = d.account_id and b.account_id = m.owner_id)
        and case when m.id = any (d.pushed) and d.pushed_on >= (r.released_at at time zone d.zone)::date then p_episode = any (d.owed)
          else d.pushed_on is distinct from (p_at at time zone d.zone)::date or cardinality(d.pushed) < 3 end)
    and app.phone_live(d) $$;
-- What a phone owes with one more episode: the newest three, and only the newest of each drama.
create function app.owe(p_owed uuid[], p_episode uuid) returns uuid[] language sql stable set search_path = '' as $$
  select array(select x.id from (select o.id, o.n from unnest(p_owed) with ordinality o(id, n) join app.episodes e on e.id = o.id
      where e.drama_id <> (select drama_id from app.episodes where id = p_episode) order by o.n desc limit 2) x order by x.n) || p_episode $$;
revoke all on function app.quiet_until(text, timestamptz), app.phone_live(app.devices), app.push_fit(app.devices, uuid, timestamptz), app.owe(uuid[], uuid) from public;
grant execute on function app.quiet_until(text, timestamptz), app.phone_live(app.devices), app.push_fit(app.devices, uuid, timestamptz), app.owe(uuid[], uuid) to app_worker;

alter table app.inbox        enable row level security; alter table app.inbox        force row level security;
alter table app.inbox_seen   enable row level security; alter table app.inbox_seen   force row level security;
alter table app.releases     enable row level security; alter table app.releases     force row level security;
alter table app.devices      enable row level security; alter table app.devices      force row level security;
alter table app.push_control enable row level security; alter table app.push_control force row level security;
create policy inbox_own     on app.inbox      for select to app_user using (account_id = (select app.me()));
create policy seen_own      on app.inbox_seen for all to app_user using (account_id = (select app.me())) with check (account_id = (select app.me()));
create policy releases_read on app.releases   for select to app_user using ((select true from app.episodes e where e.id = episode_id) is true);  -- as comments_public
create policy devices_read  on app.devices    for select to app_user using (account_id = (select app.me()));
create policy devices_drop  on app.devices    for delete to app_user using (account_id = (select app.me()));
-- What the triggers and keep_device do, for whichever login set them off.
create policy releases_note on app.releases for insert to app_user, owner_migrator with check (pg_trigger_depth() > 0);
create policy inbox_note    on app.inbox    for insert to owner_migrator with check (session_user in ('app_user', 'app_worker'));
create policy inbox_told    on app.inbox    for select to owner_migrator using (session_user in ('app_user', 'app_worker'));
create policy handles_note  on app.handles  for select to owner_migrator using (session_user in ('app_user', 'app_worker'));
create policy channels_note on app.channels for select to owner_migrator using (session_user in ('app_user', 'app_worker'));
create policy episodes_note on app.episodes for select to owner_migrator using (session_user in ('app_user', 'app_worker'));
create policy devices_keep  on app.devices  for all to owner_migrator using (session_user = 'app_user') with check (session_user = 'app_user');
alter policy dramas_gone    on app.dramas using (session_user in ('app_user', 'app_worker'));
alter policy blocks_answer  on app.blocks using (session_user in ('app_user', 'app_worker'));
create policy inbox_worker    on app.inbox        for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy seen_worker     on app.inbox_seen   for select to app_worker using ((select app.worker_id()) is not null);
create policy releases_worker on app.releases     for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy devices_worker  on app.devices      for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy control_worker  on app.push_control for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy control_user    on app.push_control for select to app_user using (false);
create policy sessions_push   on app.sessions       for select to app_worker using ((select app.worker_id()) is not null and (select app.job_kind()) = 'social');
create policy epochs_push     on app.session_epochs for select to app_worker using ((select app.worker_id()) is not null and (select app.job_kind()) = 'social');
grant select on app.inbox to app_user;
grant select, insert, update on app.inbox_seen to app_user;
grant select (episode_id, drama_id, released_at), insert (episode_id, drama_id) on app.releases to app_user;
grant select (id, account_id, zone, seen_at), delete on app.devices to app_user;
grant select, insert, delete, update (ring_at) on app.inbox to app_worker;
grant select, insert, update on app.releases to app_worker;
grant select, update, delete on app.devices to app_worker;
grant select, update on app.push_control to app_worker;
grant execute on function app.blocked_by(uuid, uuid) to app_worker;
grant select (id, account_id, generation, expires_at, revoked_at) on app.sessions to app_worker;
grant select (actor_id, epoch) on app.session_epochs to app_worker;
