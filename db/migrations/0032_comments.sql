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
  reason     text check (reason in ('WORD', 'OWNER_WORD', 'LINK', 'NUMBER', 'REPEAT', 'BLOCKED', 'CHILD')),
  pinned     boolean not null default false,
  hearted    boolean not null default false,
  likes      integer not null default 0,                                  -- likes and replies are copies made by the count folder
  replies    integer not null default 0,
  created_at timestamptz not null default now(),
  edited_at  timestamptz,
  edits      smallint not null default 0,
  check (state <> 'deleted' or (body = '' and plain = '')),
  -- A held comment has a reason; a hidden one gets it when a later edit would be held. CHILD is closed to the creator.
  check (state = 'hidden' or (state = 'held') = (reason is not null)),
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
-- Any account may block another. For a creator it covers every drama they own; nothing ever tells the blocked account. id stands for the account in answers.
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
  category text not null check (category in ('abuse', 'threat', 'sexual', 'spam', 'child', 'own')),
  owner_id uuid references app.accounts (id) on delete cascade,
  unique nulls not distinct (owner_id, word),
  check ((category = 'own') = (owner_id is not null))
);
-- A word of category child holds nothing by itself; beside a sexual one it goes to the child safety lane.
insert into app.words (word, typed, category) values
  ('kuta', 'kutta', 'abuse'), ('kutiya', 'kutiya', 'abuse'), ('kamina', 'kamina', 'abuse'), ('harami', 'harami', 'abuse'),
  ('haramkhor', 'haramkhor', 'abuse'), ('haramzada', 'haramzada', 'abuse'),
  ('kil you', 'kill you', 'threat'), ('jan se mar dunga', 'jaan se maar dunga', 'threat'), ('acid atack', 'acid attack', 'threat'),
  ('porn', 'porn', 'sexual'), ('nude', 'nude', 'sexual'), ('sex chat', 'sex chat', 'sexual'),
  ('earn money online', 'earn money online', 'spam'), ('fri recharge', 'free recharge', 'spam'),
  ('loan aproved', 'loan approved', 'spam'), ('join my telegram', 'join my telegram', 'spam'),
  ('child', 'child', 'child'), ('kid', 'kid', 'child'), ('minor', 'minor', 'child'), ('schul girl', 'school girl', 'child'),
  ('bachi', 'bachi', 'child'), ('bacha', 'bacha', 'child'), ('nabalig', 'nabalig', 'child');
-- VD-514, VD-516: the words of a reported or staff-removed comment, out of every API answer for 180 days, then erased.
create table app.kept_comments (
  comment_id uuid not null,                                               -- no key: the copy outlives the comment
  account_id uuid not null,
  body       text not null,
  cause      text not null check (cause in ('reported', 'removed')),
  kept_until timestamptz not null default now() + interval '180 days',
  primary key (comment_id, body)
);
create index kept_comments_until_idx on app.kept_comments (kept_until);

-- Two narrow answers about rows the writer may not read: the word lists, and blocks set by others.
create function app.held_word(p_plain text, p_owner uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when bool_or(category = 'child') and bool_or(category = 'sexual') then 'CHILD'
      when bool_or(owner_id is null and category <> 'child') then 'WORD' when bool_or(owner_id is not null) then 'OWNER_WORD' end
    from app.words where (owner_id is null or owner_id = p_owner) and position(' ' || word || ' ' in p_plain) > 0 $$;
create function app.blocked_by(p_owner uuid, p_account uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from app.blocks where owner_id = p_owner and account_id = p_account) $$;
revoke all on function app.held_word(text, uuid), app.blocked_by(uuid, uuid) from public;
grant execute on function app.held_word(text, uuid), app.blocked_by(uuid, uuid) to app_user;

-- Why a text waits, or null when it may show. LINK and NUMBER come with the row: the API reads those signs (policy/words).
create function app.comment_reason(c app.comments) returns text language sql stable set search_path = '' as $$
  select coalesce(app.held_word(c.plain, c.owner_id), case when c.reason in ('LINK', 'NUMBER') then c.reason end,
    -- Short praise ("Nice!") may repeat.
    case when char_length(c.plain) >= 14 and exists (select from app.comments x where x.account_id = c.account_id and x.id <> c.id
      and x.plain = c.plain and x.created_at > now() - interval '1 day') then 'REPEAT' end,
    case when app.blocked_by(c.owner_id, c.account_id) then 'BLOCKED' end) $$;
revoke all on function app.comment_reason(app.comments) from public;
grant execute on function app.comment_reason(app.comments) to app_user;

-- Where a comment may stand: whether the caller can watch the episode, and whose drama it is. No row: unknown to him.
create function app.comment_place(p_episode uuid) returns table (access text, drama_id uuid, owner_id uuid, closed boolean)
  language sql stable set search_path = '' as $$
  select a.access, d.id, d.owner_id, exists (select from app.comment_rules r where r.drama_id = d.id and r.closed)
    from app.episode_access(p_episode) a (access) join app.episodes e on e.id = p_episode join app.dramas d on d.id = e.drama_id where a.access is not null $$;
revoke all on function app.comment_place(uuid) from public;
grant execute on function app.comment_place(uuid) to app_user;
create function app.comment_new() returns trigger language plpgsql set search_path = '' as $$
declare v_place record; v_channel text; v_minute bigint; v_day bigint;
begin
  if session_user <> 'app_user' then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.account_id::text, 32));  -- one writer's own comments, one at a time
  if exists (select from app.comments where id = new.id and account_id = new.account_id) then return null; end if;  -- a resend
  select * into v_place from app.comment_place(new.episode_id);
  if not found then raise exception 'no such episode' using errcode = '42501'; end if;
  if v_place.access = 'locked' then raise exception 'locked' using errcode = 'TR034'; end if;
  new.drama_id := v_place.drama_id; new.owner_id := v_place.owner_id;
  if new.parent_id is not null and not exists (select from app.comments
      where id = new.parent_id and episode_id = new.episode_id and parent_id is null
        and (state = 'shown' or (state in ('held', 'hidden') and account_id = new.account_id))) then  -- his own: he is not told that it waits
    raise exception 'no such comment' using errcode = '42501';
  end if;
  select state into v_channel from app.channels where owner_id = new.account_id;
  if v_channel is null then raise exception 'no public name' using errcode = 'TR035'; end if;
  if v_channel <> 'active' then raise exception 'suspended' using errcode = 'TR032'; end if;
  if v_place.closed then raise exception 'comments are closed' using errcode = 'TR031'; end if;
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
declare v_me uuid; v_channel text;
begin
  if session_user <> 'app_user' or pg_trigger_depth() > 1 then return new; end if;  -- deeper: a block at work (block_changed)
  v_me := app.me();
  if old.state = 'deleted' then raise exception 'deleted' using errcode = '42501'; end if;
  if new.state = 'deleted' or new.body is distinct from old.body then
    if old.account_id is distinct from v_me then raise exception 'not the writer' using errcode = '42501'; end if;
    if new.state = 'deleted' then
      new.body := ''; new.plain := ''; new.reason := null; new.pinned := false; new.hearted := false;
    elsif old.created_at < now() - interval '15 minutes' or old.edits >= 20 then
      raise exception 'no longer editable' using errcode = 'TR031';
    else
      select state into v_channel from app.channels where owner_id = v_me;
      if v_channel is distinct from 'active' then raise exception 'suspended' using errcode = 'TR032'; end if;
      if exists (select from app.comment_rules where drama_id = old.drama_id and closed) then
        raise exception 'comments are closed' using errcode = 'TR031';
      end if;
      -- A hidden comment stays hidden, does not say so and keeps what is wrong with its new text. BLOCKED is no reason there:
      -- lifting a block frees held rows only.
      new.reason := app.comment_reason(new);
      if old.state = 'hidden' then new.reason := nullif(new.reason, 'BLOCKED'); end if;
      new.state := case when old.state = 'hidden' then 'hidden' when new.reason is null then 'shown' else 'held' end;
      new.edits := old.edits + 1;
      new.pinned := old.pinned and new.reason is null; new.hearted := old.hearted;  -- the creator's, not the writer's
      new.edited_at := now();
    end if;
    return new;
  end if;
  if old.owner_id is distinct from v_me then raise exception 'not the creator' using errcode = '42501'; end if;
  if old.state = 'hidden' and old.reason is not null then
    new.reason := old.reason;                                             -- showing it means: it waits, and the creator reads why
    if new.state = 'shown' then new.state := 'held'; end if;
  elsif new.state <> 'held' then
    new.reason := null;
  end if;
  if new.state <> 'shown' then new.pinned := false; end if;
  return new;
end $$;
create trigger comment_change before update on app.comments for each row execute function app.comment_change();

-- VD-517: a block takes the account's comments on my dramas out of sight, and lifting it brings them back.
create function app.block_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    -- An edit may be turning a held row into a shown one at this moment: wait for it, then the update below sees what it left.
    perform from app.comments where owner_id = new.owner_id and account_id = new.account_id and state = 'held' order by id for update;
    update app.comments set state = 'held', reason = 'BLOCKED', pinned = false
      where owner_id = new.owner_id and account_id = new.account_id and state = 'shown';
  else
    update app.comments set state = 'shown', reason = null
      where owner_id = old.owner_id and account_id = old.account_id and state = 'held' and reason = 'BLOCKED';
  end if;
  return null;
end $$;
revoke all on function app.block_changed() from public;
create trigger block_changed after insert or delete on app.blocks for each row execute function app.block_changed();

-- For the safety lane: called when a report opens or staff remove the comment, before its words are wiped.
create function app.keep_comment(p_comment uuid, p_cause text) returns void language sql security definer set search_path = '' as $$
  insert into app.kept_comments (comment_id, account_id, body, cause)
    select id, account_id, body, p_cause from app.comments where id = p_comment and body <> '' on conflict do nothing $$;
revoke all on function app.keep_comment(uuid, text) from public;
grant execute on function app.keep_comment(uuid, text) to app_worker;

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
alter table app.kept_comments enable row level security; alter table app.kept_comments force row level security;
create policy comments_public on app.comments for select to app_user
  using (state in ('shown', 'deleted') and (select true from app.episodes e where e.id = episode_id) is true);  -- one lookup a row: "exists" may read every episode first
create policy comments_own    on app.comments for select to app_user using (account_id = (select app.me())
  or (owner_id = (select app.me()) and reason is distinct from 'CHILD'));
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
create policy comments_blocks on app.comments for all to owner_migrator
  using (session_user in ('app_user', 'app_worker')) with check (session_user = 'app_user' and pg_trigger_depth() > 0);
create policy kept_add       on app.kept_comments for insert to owner_migrator with check (session_user in ('app_user', 'app_worker'));
create policy words_answer  on app.words  for select to owner_migrator using (session_user = 'app_user');
create policy comments_worker on app.comments      for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy rules_worker    on app.comment_rules for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy blocks_worker   on app.blocks        for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy kept_worker     on app.kept_comments for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy words_worker    on app.words         for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, insert (id, episode_id, account_id, parent_id, body, plain, reason), update (body, plain, state, reason, pinned, hearted) on app.comments to app_user;
grant select, insert, update on app.comment_rules to app_user;
grant select, delete, insert (owner_id, account_id) on app.blocks to app_user;
grant select, delete, insert on app.words to app_user;
grant select, update (likes, replies) on app.comments to app_worker;
grant select on app.comment_rules, app.blocks to app_worker;
grant select, delete on app.kept_comments to app_worker;
grant select, insert, delete on app.words to app_worker;                   -- staff load the rest of the platform's list

-- A comment can be liked too.
drop policy marks_add on app.marks;
create policy marks_add on app.marks for insert to app_user with check (account_id = (select app.me()) and (
  exists (select from app.dramas d where d.id = target_id and d.state = 'published' and not d.held)
  or (kind = 'like' and exists (select from app.episodes e join app.dramas d on d.id = e.drama_id
    where e.id = target_id and e.state = 'published' and not e.held and d.state = 'published' and not d.held))
  or (kind = 'like' and exists (select from app.comments c where c.id = target_id
    and (c.state = 'shown' or (c.state <> 'deleted' and c.account_id = (select app.me())))))
  or (kind = 'follow' and exists (select from app.channels c where c.id = target_id and c.state = 'active'))));
