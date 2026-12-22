-- VD-522 to VD-524 · Shares, a creator's posts with polls, and premieres.
-- The phone makes a link's id, so sharing works offline. A row says which link leads where; who shared is forgotten after two days.
create table app.shares (
  link      text primary key check (link ~ '^[0-9a-hjkmnp-tv-z]{10}$'),
  target_id uuid not null,                                                -- a drama or an episode; no foreign key, as in 0030
  viewer_id uuid,                                                         -- an account, or a guest's viewer id; null once the day's count is safe
  day       date not null default (now() at time zone 'Asia/Kolkata')::date,
  counted   boolean not null
);
create unique index shares_once_uidx on app.shares (viewer_id, target_id, day) where counted;
create index shares_viewer_idx on app.shares (viewer_id, day) where viewer_id is not null;
create index shares_target_idx on app.shares (target_id) where counted;
create index shares_named_idx on app.shares (day) where viewer_id is not null;  -- the nightly forgetting
-- One day's shares per network, so many fresh guests behind one address do not lift a count. Never logged, erased every night.
create unlogged table app.share_sources (
  source    bytea not null,                                               -- a hash of the day and the network
  target_id uuid not null,
  day       date not null,
  n         integer not null,
  primary key (source, target_id)
);

-- The same person's viewer ids come together, the present one first: a guest who signed in is not counted twice.
create function app.share(p_viewers uuid[], p_target uuid, p_link text, p_address inet) returns void
  language plpgsql security definer set search_path = '' as $$
declare
  v_day date := (now() at time zone 'Asia/Kolkata')::date;
  v_source bytea := sha256(convert_to(v_day || coalesce(network(set_masklen(p_address, case family(p_address) when 6 then 64 else 32 end))::text, ''), 'UTF8'));
  v_old uuid; v_seen boolean; v_all bigint; v_from integer;
begin
  if not exists (select from app.dramas where id = p_target and state = 'published' and not held)
    and not exists (select from app.episodes e join app.dramas d on d.id = e.drama_id
      where e.id = p_target and e.state = 'published' and not e.held and d.state = 'published' and not d.held) then
    raise exception 'nothing to share' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_viewers[1]::text, 33));   -- one person's shares, one at a time
  select target_id into v_old from app.shares where link = p_link;
  if v_old = p_target then return; end if;                                -- a resend
  select coalesce(sum(n), 0) into v_all from app.share_sources where source = v_source;
  if 50 <= (select count(*) from app.shares where viewer_id = any (p_viewers) and day = v_day)
    or v_all >= 20000 then                                                -- a network may be a whole city: long before this its shares only stop to count
    raise exception 'too many shares' using errcode = 'TR033';
  end if;
  v_seen := exists (select from app.shares where viewer_id = any (p_viewers) and target_id = p_target and day = v_day and counted);
  if not v_seen then                                                      -- a repeat takes no place of the network
    insert into app.share_sources as s (source, target_id, day, n) values (v_source, p_target, v_day, 1)
      on conflict (source, target_id) do update set n = s.n + 1 returning n into v_from;
  end if;
  insert into app.shares (link, target_id, viewer_id, day, counted)
    values (p_link, p_target, p_viewers[1], v_day, not v_seen and v_from <= 20 and v_all < 1000) on conflict (link) do nothing;
  -- Whoever knew the link first keeps it. Read after the insert: another person may have sent it in this instant.
  if p_target <> (select target_id from app.shares where link = p_link) then raise exception 'the link is taken' using errcode = 'TR031'; end if;
end $$;
create function app.count_share() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app.count_deltas values (new.target_id, 'shares', 1);
  return null;
end $$;
create trigger share_counted after insert on app.shares for each row when (new.counted) execute function app.count_share();
-- Where a link leads. The answer is the same for everyone and names nobody.
create function app.link_target(p_link text) returns uuid language sql stable security definer set search_path = '' as $$
  select target_id from app.shares where link = p_link $$;
revoke all on function app.count_share(), app.share(uuid[], uuid, text, inet), app.link_target(text) from public;
grant execute on function app.share(uuid[], uuid, text, inet), app.link_target(text) to app_user;

create table app.posts (
  id         uuid primary key,                                            -- made by the studio, so a resend is one post
  channel_id uuid not null references app.channels (id),
  owner_id   uuid not null references app.accounts (id) on delete cascade,
  drama_id   uuid references app.dramas (id),
  body       text not null check (char_length(body) <= 2000),
  plain      text not null default '',
  choices    text[] check (cardinality(choices) between 2 and 4),
  closes_at  timestamptz,
  publish_at timestamptz not null default now(),
  state      text not null check (state in ('shown', 'held', 'hidden', 'deleted')),
  reason     text check (reason in ('WORD', 'LINK', 'NUMBER', 'CHILD')),
  created_at timestamptz not null default now(),
  edited_at  timestamptz,
  check ((choices is null) = (closes_at is null)),
  check (state <> 'deleted' or (body = '' and plain = '' and choices is null)),
  check ((state = 'held') = (reason is not null))
);
create index posts_channel_idx on app.posts (channel_id, publish_at desc, id desc);
create index posts_owner_idx on app.posts (owner_id, created_at desc);
create index posts_drama_idx on app.posts (drama_id);
-- target_id is the post. No foreign key: a vote touches no row that another vote touches.
create table app.votes (
  target_id  uuid not null,
  account_id uuid not null references app.accounts (id) on delete cascade,
  choice     smallint not null check (choice between 1 and 4),
  counted    boolean not null default true,                               -- false for someone the poll's creator blocked; he is not told
  metric     text generated always as (case when counted then 'vote_' || choice else 'vote_unseen' end) stored,
  primary key (target_id, account_id)
);
create index votes_account_idx on app.votes (account_id);
create index votes_count_idx on app.votes (target_id, metric);
create trigger votes_added after insert on app.votes referencing new table as added for each statement execute function app.count_marks();
create trigger votes_gone after delete on app.votes referencing old table as gone for each statement execute function app.count_marks();
create trigger votes_moved after update on app.votes referencing old table as gone new table as added for each statement execute function app.count_marks();

create function app.post_write() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_me uuid := app.actor_id();
begin
  if session_user <> 'app_user' then return new; end if;
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended(v_me::text, 34));
    -- A post that is already there goes on as an update.
    if not exists (select from app.posts where id = new.id)
      and 10 <= (select count(*) from app.posts where owner_id = v_me and created_at > now() - interval '1 day') then
      raise exception 'too many posts' using errcode = 'TR033';
    end if;
  elsif old.state = 'deleted' then
    raise exception 'deleted' using errcode = '42501';
  elsif new.state = 'deleted' then
    new.body := ''; new.plain := ''; new.choices := null; new.closes_at := null; new.reason := null;
    return new;
  else
    if new.choices is distinct from old.choices then
      perform pg_advisory_xact_lock(hashtextextended(new.id::text, 35));     -- votes hold it shared
      if exists (select from app.votes where target_id = new.id) then raise exception 'votes are in' using errcode = 'TR031'; end if;
    end if;
    new.edited_at := now();
  end if;
  new.reason := case when tg_op = 'UPDATE' and old.state = 'hidden' then null else coalesce(app.held_word(new.plain, null), new.reason) end;
  new.state := case when tg_op = 'UPDATE' and old.state = 'hidden' then 'hidden' when new.reason is null then 'shown' else 'held' end;
  return new;
end $$;
revoke all on function app.post_write() from public;
create trigger post_write before insert or update on app.posts for each row execute function app.post_write();

create function app.vote_write() returns trigger language plpgsql set search_path = '' as $$
declare v_post app.posts;
begin
  if session_user <> 'app_user' then return new; end if;
  perform pg_advisory_xact_lock_shared(hashtextextended(new.target_id::text, 35));
  select * into v_post from app.posts where id = new.target_id and state = 'shown' and publish_at <= now() and choices is not null;
  if not found then raise exception 'no such poll' using errcode = '42501'; end if;
  if v_post.closes_at <= now() then raise exception 'the poll has ended' using errcode = 'TR031'; end if;
  if new.choice > cardinality(v_post.choices) then raise exception 'no such choice' using errcode = '22023'; end if;
  new.counted := not app.blocked_by(v_post.owner_id, new.account_id);
  return new;
end $$;
create trigger vote_write before insert or update on app.votes for each row execute function app.vote_write();

-- The totals, or null for someone who has not voted while the poll is open. Without an identity only a closed poll answers.
create function app.poll_votes(p_post uuid) returns bigint[] language sql stable security definer set search_path = '' as $$
  select array(select coalesce(t.n, 0) from generate_series(1, cardinality(p.choices)) k
      left join app.target_counts t on t.target_id = p.id and t.metric = 'vote_' || k order by k)
    from app.posts p where p.id = p_post and p.choices is not null and (p.closes_at <= now() or p.owner_id = app.actor_id()
      or exists (select from app.votes v where v.target_id = p.id and v.account_id = app.actor_id())) $$;
revoke all on function app.poll_votes(uuid) from public;
grant execute on function app.poll_votes(uuid) to app_user;

alter table app.shares        enable row level security; alter table app.shares        force row level security;
alter table app.share_sources enable row level security; alter table app.share_sources force row level security;
alter table app.posts         enable row level security; alter table app.posts         force row level security;
alter table app.votes         enable row level security; alter table app.votes         force row level security;
create policy shares_make   on app.shares        for all to owner_migrator using (session_user = 'app_user') with check (session_user = 'app_user');
create policy sources_make  on app.share_sources for all to owner_migrator using (session_user = 'app_user') with check (session_user = 'app_user');
create policy posts_public  on app.posts for select to app_user
  using (state = 'shown' and publish_at <= now() and exists (select from app.channels c where c.id = channel_id));
create policy posts_owner   on app.posts for all to app_user using (owner_id = (select app.me()))
  with check (owner_id = (select app.me()) and exists (select from app.channels c where c.id = channel_id and c.owner_id = (select app.me()) and c.state = 'active')
    and (drama_id is null or exists (select from app.dramas d where d.id = drama_id and d.owner_id = (select app.me()))));
create policy posts_answer  on app.posts for select to owner_migrator using (session_user = 'app_user');
create policy votes_own     on app.votes for all to app_user using (account_id = (select app.me())) with check (account_id = (select app.me()));
create policy votes_answer  on app.votes for select to owner_migrator using (session_user = 'app_user');
create policy counts_answer on app.target_counts for select to owner_migrator using (session_user = 'app_user');
create policy shares_worker  on app.shares        for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy sources_worker on app.share_sources for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy posts_worker   on app.posts         for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy votes_worker   on app.votes         for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, insert (id, channel_id, owner_id, drama_id, body, plain, reason, choices, closes_at, publish_at),
  update (drama_id, body, plain, reason, choices, closes_at, publish_at, state) on app.posts to app_user;
grant select, insert (target_id, account_id, choice), update (choice) on app.votes to app_user;
grant select (link, target_id, day, viewer_id, counted), update (viewer_id) on app.shares to app_worker;
grant select, delete on app.share_sources to app_worker;
grant select, update (state, reason) on app.posts to app_worker;
grant select on app.votes to app_worker;

-- VD-524 · A premiere is a planned episode everyone may know about before it is out. Its start is the plan itself
-- (episodes.release_at), so moving the plan moves the premiere and there is one time only.
create table app.premieres (
  episode_id uuid primary key references app.episodes (id) on delete cascade,
  owner_id   uuid not null references app.accounts (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index premieres_owner_idx on app.premieres (owner_id);
create function app.premiere_new() returns trigger language plpgsql set search_path = '' as $$
declare v_episode app.episodes;
begin
  select * into v_episode from app.episodes where id = new.episode_id and owner_id = new.owner_id;
  if not found then raise exception 'no such episode' using errcode = '42501'; end if;
  if v_episode.state <> 'scheduled' or v_episode.release_at < now() + interval '60 minutes' then
    raise exception 'plan it an hour ahead' using errcode = 'TR031';
  end if;
  return new;
end $$;
create trigger premiere_new before insert on app.premieres for each row execute function app.premiere_new();

-- What everyone may know of a premiere, before and after its start. Nothing of a held, hidden or removed one, nor of a
-- suspended channel. It holds no way to the video.
create function app.premiere(p_episode uuid) returns table (episode_id uuid, drama_id uuid, owner_id uuid, title text, number integer,
    starts_at timestamptz, started boolean, comments_open boolean) language sql stable security definer set search_path = '' as $$
  select e.id, d.id, d.owner_id, d.title, e.number, e.release_at, e.state = 'published',
      e.release_at <= now() + interval '30 minutes' and not exists (select from app.comment_rules r where r.drama_id = d.id and r.closed)
    from app.premieres p join app.episodes e on e.id = p.episode_id join app.dramas d on d.id = e.drama_id join app.channels c on c.id = d.channel_id
    where p.episode_id = p_episode and e.state in ('scheduled', 'published') and not e.held and d.state in ('draft', 'published')
      and not d.held and c.state = 'active' $$;
-- Where comments may stand (0032): from half an hour before the start also under a premiere, for everyone alike.
create or replace function app.comment_place(p_episode uuid) returns table (access text, drama_id uuid, owner_id uuid, closed boolean)
  language sql stable set search_path = '' as $$
  select a.access, d.id, d.owner_id, exists (select from app.comment_rules r where r.drama_id = d.id and r.closed)
    from app.episode_access(p_episode) a (access) join app.episodes e on e.id = p_episode join app.dramas d on d.id = e.drama_id where a.access is not null
  union all
  select 'free', p.drama_id, p.owner_id, not p.comments_open from app.premiere(p_episode) p
    where not p.started and p.starts_at <= now() + interval '30 minutes' $$;
revoke all on function app.premiere(uuid), app.comment_place(uuid) from public;
grant execute on function app.premiere(uuid), app.comment_place(uuid) to app_user;
alter policy comments_public on app.comments using (state in ('shown', 'deleted')
  and ((select true from app.episodes e where e.id = episode_id) is true or exists (select from app.premiere(episode_id))));

alter table app.premieres enable row level security; alter table app.premieres force row level security;
create policy premieres_owner  on app.premieres for all to app_user using (owner_id = (select app.me())) with check (owner_id = (select app.me()));
create policy premieres_answer on app.premieres for select to owner_migrator using (session_user = 'app_user');
create policy rules_answer     on app.comment_rules for select to owner_migrator using (session_user = 'app_user');
create policy premieres_worker on app.premieres for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, delete, insert (episode_id, owner_id) on app.premieres to app_user;
grant select on app.premieres to app_worker;
