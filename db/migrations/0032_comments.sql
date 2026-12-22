-- VD-514 to VD-517 · Comments, their filter, blocks and the creator's tools.
-- The API sends a text and its normal form; this file decides whether it shows, so no code path can skip the filter.
create table app.comments (
  id         uuid primary key,                                            -- made by the phone, so a resend is one comment
  episode_id uuid not null references app.episodes (id),
  drama_id   uuid not null references app.dramas (id),
  owner_id   uuid not null references app.accounts (id),                  -- the drama's creator
  account_id uuid not null references app.accounts (id) on delete cascade,
  parent_id  uuid references app.comments (id) on delete cascade,         -- one level: a reply's parent has none
  body       text not null check (char_length(body) <= 1000),
  plain      text not null default '',                                    -- the normal form the filter reads
  state      text not null check (state in ('shown', 'held', 'hidden', 'deleted')),
  reason     text check (reason in ('WORD', 'OWNER_WORD', 'LINK', 'REPEAT')),
  pinned     boolean not null default false,
  hearted    boolean not null default false,
  likes      integer not null default 0,                                  -- likes and replies are copies made by the count folder
  replies    integer not null default 0,
  created_at timestamptz not null default now(),
  edited_at  timestamptz,
  check (state <> 'deleted' or (body = '' and plain = '')),
  check ((state = 'held') = (reason is not null)),
  check (not pinned or (parent_id is null and state = 'shown'))
);
create index comments_new_idx on app.comments (episode_id, created_at desc, id desc);
create index comments_top_idx on app.comments (episode_id, likes desc, id desc) where parent_id is null;
create unique index comments_pin_uidx on app.comments (episode_id) where pinned;
create index comments_parent_idx on app.comments (parent_id, created_at, id);
create index comments_account_idx on app.comments (account_id, created_at desc);
create index comments_owner_idx on app.comments (owner_id, state, created_at desc);
create index comments_drama_idx on app.comments (drama_id);

create table app.comment_rules (
  drama_id uuid primary key references app.dramas (id) on delete cascade,
  closed   boolean not null default false
);
-- Any account may block another. For a creator it covers every drama they own. id stands for the account in answers.
create table app.blocks (
  id         uuid not null unique default uuidv7(),
  owner_id   uuid not null references app.accounts (id) on delete cascade,
  account_id uuid not null references app.accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, account_id),
  check (owner_id <> account_id)
);
create index blocks_account_idx on app.blocks (account_id);
-- owner_id null is the platform's list, kept by staff; a creator's own words cover their dramas. word is in normal form.
create table app.words (
  word     text not null check (char_length(word) between 1 and 80),
  typed    text not null,
  category text not null check (category in ('abuse', 'threat', 'sexual', 'spam', 'own')),
  owner_id uuid references app.accounts (id) on delete cascade,
  unique nulls not distinct (owner_id, word),
  check ((category = 'own') = (owner_id is not null))
);
insert into app.words (word, typed, category) values
  ('kuta', 'kutta', 'abuse'), ('kutiya', 'kutiya', 'abuse'), ('kamina', 'kamina', 'abuse'), ('harami', 'harami', 'abuse'),
  ('haramkhor', 'haramkhor', 'abuse'), ('haramzada', 'haramzada', 'abuse'),
  ('kil you', 'kill you', 'threat'), ('jan se mar dunga', 'jaan se maar dunga', 'threat'), ('acid atack', 'acid attack', 'threat'),
  ('porn', 'porn', 'sexual'), ('nude pics', 'nude pics', 'sexual'), ('sex chat', 'sex chat', 'sexual'),
  ('earn money online', 'earn money online', 'spam'), ('fri recharge', 'free recharge', 'spam'),
  ('loan aproved', 'loan approved', 'spam'), ('join my telegram', 'join my telegram', 'spam');

-- Two narrow answers about rows the writer may not read: the word lists, and blocks set by others.
create function app.held_word(p_plain text, p_owner uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when owner_id is null then 'WORD' else 'OWNER_WORD' end from app.words
    where (owner_id is null or owner_id = p_owner) and position(' ' || word || ' ' in p_plain) > 0
    order by owner_id nulls first limit 1 $$;
create function app.contact_refused(p_one uuid, p_other uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from app.blocks where (owner_id = p_one and account_id = p_other) or (owner_id = p_other and account_id = p_one)) $$;
revoke all on function app.held_word(text, uuid), app.contact_refused(uuid, uuid) from public;
grant execute on function app.held_word(text, uuid), app.contact_refused(uuid, uuid) to app_user;

-- Why a text waits for the creator, or null when it may show.
create function app.comment_reason(c app.comments) returns text language plpgsql stable set search_path = '' as $$
declare v_word text := app.held_word(c.plain, c.owner_id);
begin
  if v_word is not null then return v_word; end if;
  if c.body ~* '(https?://|www\.|\m[a-z0-9-]+\.(com|in|net|org|co|io|me|app|xyz|info|link|site|online|shop|club|live|tv|ly|gl|cc|top|biz|store)\M)'
    and (select created_at from app.accounts where id = c.account_id) > now() - interval '7 days' then return 'LINK'; end if;
  -- Short praise ("Nice!") may repeat.
  if char_length(c.plain) >= 14 and exists (select from app.comments x where x.account_id = c.account_id and x.id <> c.id
    and x.plain = c.plain and x.created_at > now() - interval '1 day') then return 'REPEAT'; end if;
  return null;
end $$;
revoke all on function app.comment_reason(app.comments) from public;
grant execute on function app.comment_reason(app.comments) to app_user;

create function app.comment_new() returns trigger language plpgsql set search_path = '' as $$
declare v_access text; v_author uuid; v_minute bigint; v_day bigint;
begin
  if session_user <> 'app_user' then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.account_id::text, 32));  -- one writer's own comments, one at a time
  if exists (select from app.comments where id = new.id and account_id = new.account_id) then return null; end if;  -- a resend
  v_access := app.episode_access(new.episode_id);
  if v_access is null then raise exception 'no such episode' using errcode = '42501'; end if;
  if v_access = 'locked' then raise exception 'locked' using errcode = 'TR034'; end if;
  select d.id, d.owner_id into strict new.drama_id, new.owner_id from app.episodes e join app.dramas d on d.id = e.drama_id where e.id = new.episode_id;
  if new.parent_id is not null then
    select account_id into v_author from app.comments where id = new.parent_id and episode_id = new.episode_id and parent_id is null and state = 'shown';
    if v_author is null then raise exception 'no such comment' using errcode = '42501'; end if;
  end if;
  if exists (select from app.comment_rules where drama_id = new.drama_id and closed) then raise exception 'comments are closed' using errcode = 'TR031'; end if;
  if app.contact_refused(new.account_id, new.owner_id) or (v_author is not null and app.contact_refused(new.account_id, v_author)) then
    raise exception 'blocked' using errcode = 'TR032';
  end if;
  select count(*) filter (where created_at > now() - interval '1 minute'), count(*) into v_minute, v_day
    from app.comments where account_id = new.account_id and created_at > now() - interval '1 day';
  if v_minute >= 10 or v_day >= 200 then raise exception 'too many comments' using errcode = 'TR033'; end if;
  new.reason := app.comment_reason(new);
  new.state := case when new.reason is null then 'shown' else 'held' end;
  return new;
end $$;
create trigger comment_new before insert on app.comments for each row execute function app.comment_new();

-- The writer changes or wipes the text; the creator changes what shows. Nobody else changes anything.
create function app.comment_change() returns trigger language plpgsql set search_path = '' as $$
declare v_me uuid;
begin
  if session_user <> 'app_user' then return new; end if;
  v_me := app.me();
  if old.state = 'deleted' then raise exception 'deleted' using errcode = '42501'; end if;
  if new.state = 'deleted' or new.body is distinct from old.body then
    if old.account_id is distinct from v_me then raise exception 'not the writer' using errcode = '42501'; end if;
    if new.state = 'deleted' then
      new.body := ''; new.plain := ''; new.reason := null; new.pinned := false; new.hearted := false;
    elsif old.state = 'hidden' or old.created_at < now() - interval '15 minutes' then
      raise exception 'no longer editable' using errcode = 'TR031';
    else
      new.reason := app.comment_reason(new);
      new.state := case when new.reason is null then 'shown' else 'held' end;
      new.pinned := new.pinned and new.reason is null;
      new.edited_at := now();
    end if;
    return new;
  end if;
  if old.owner_id is distinct from v_me then raise exception 'not the creator' using errcode = '42501'; end if;
  if new.state <> 'held' then new.reason := null; end if;
  if new.state <> 'shown' then new.pinned := false; end if;
  return new;
end $$;
create trigger comment_change before update on app.comments for each row execute function app.comment_change();

create function app.count_comments() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_by integer := (tg_op <> 'DELETE' and new.state = 'shown')::integer - (tg_op <> 'INSERT' and old.state = 'shown')::integer;
  v_episode uuid := case when tg_op = 'DELETE' then old.episode_id else new.episode_id end;
  v_parent uuid := case when tg_op = 'DELETE' then old.parent_id else new.parent_id end;
begin
  if v_by <> 0 then
    insert into app.count_deltas values (v_episode, 'comments', v_by);
    if v_parent is not null then insert into app.count_deltas values (v_parent, 'replies', v_by); end if;
  end if;
  return null;
end $$;
revoke all on function app.count_comments() from public;
create trigger comment_counted after insert or delete on app.comments for each row execute function app.count_comments();
create trigger comment_recounted after update on app.comments for each row when (old.state is distinct from new.state) execute function app.count_comments();

alter table app.comments      enable row level security; alter table app.comments      force row level security;
alter table app.comment_rules enable row level security; alter table app.comment_rules force row level security;
alter table app.blocks        enable row level security; alter table app.blocks        force row level security;
alter table app.words         enable row level security; alter table app.words         force row level security;
create policy comments_public on app.comments for select to app_user
  using (state in ('shown', 'deleted') and exists (select from app.episodes e where e.id = episode_id));
create policy comments_own    on app.comments for select to app_user using (account_id = (select app.me()) or owner_id = (select app.me()));
create policy comments_add    on app.comments for insert to app_user with check (account_id = (select app.me()));
create policy comments_change on app.comments for update to app_user using (account_id = (select app.me()) or owner_id = (select app.me()))
  with check (account_id = (select app.me()) or owner_id = (select app.me()));
create policy rules_read  on app.comment_rules for select to app_user using (exists (select from app.dramas d where d.id = drama_id));
create policy rules_owner on app.comment_rules for all to app_user
  using (exists (select from app.dramas d where d.id = drama_id and d.owner_id = (select app.me())))
  with check (exists (select from app.dramas d where d.id = drama_id and d.owner_id = (select app.me())));
create policy blocks_owner on app.blocks for all to app_user using (owner_id = (select app.me())) with check (owner_id = (select app.me()));
create policy words_owner  on app.words  for all to app_user using (owner_id = (select app.me())) with check (owner_id = (select app.me()));
-- The definer functions above read as the migrator, only while the API's own login calls them.
create policy blocks_answer on app.blocks for select to owner_migrator using (session_user = 'app_user');
create policy words_answer  on app.words  for select to owner_migrator using (session_user = 'app_user');
create policy comments_worker on app.comments      for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy rules_worker    on app.comment_rules for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy blocks_worker   on app.blocks        for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy words_worker    on app.words         for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, insert (id, episode_id, account_id, parent_id, body, plain), update (body, plain, state, pinned, hearted) on app.comments to app_user;
grant select, insert, update on app.comment_rules to app_user;
grant select, delete, insert (owner_id, account_id) on app.blocks to app_user;
grant select, delete, insert on app.words to app_user;
grant select, update (likes, replies) on app.comments to app_worker;
grant select on app.comment_rules, app.blocks to app_worker;
grant select, insert, delete on app.words to app_worker;                   -- staff load the rest of the platform's list

-- A comment can be liked too; it has no dislike.
drop policy marks_add on app.marks;
create policy marks_add on app.marks for insert to app_user with check (account_id = (select app.me()) and (
  exists (select from app.dramas d where d.id = target_id and d.state = 'published' and not d.held)
  or (kind = 'follow' and exists (select from app.channels c where c.id = target_id and c.state = 'active'))
  or (kind = 'opinion' and liked and exists (select from app.comments c where c.id = target_id and c.state = 'shown'))));
