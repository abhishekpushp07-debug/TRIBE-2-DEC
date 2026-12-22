-- VD-703, VD-704.01, .07, .11 · What exactly is held: one act of an account, one file or a part of it, one comment. And the same file
-- at another door, one order of locks for whatever hides, shows or finishes a file, and a second person for the big removals.

-- parts: what of it, null for all of it. Of a frozen account the acts that stop, of a file the paths inside its package.
alter table app.restrictions drop constraint restrictions_target_kind_check,
  add constraint restrictions_target_kind_check check (target_kind in ('drama', 'episode', 'channel', 'comment', 'account', 'file')),
  add column parts text[],
  add constraint restrictions_parts_check check (parts is null or (cardinality(parts) between 1 and 8
    and case when effect = 'freeze' then parts <@ array['upload', 'release', 'comment', 'change'] else target_kind = 'file' end));
grant select (parts) on app.restrictions to app_user;
-- What of the target a decision takes, when not all of it: {"kind": "file" | "account", "id": …, "parts": […] | null}. A second person says yes to exactly this.
alter table app.cases add column part jsonb;

-- All of it is held. A part of a file or a stopped act is no answer to that.
create or replace function app.restricted(p_kind text, p_id uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.restrictions r where r.target_kind = p_kind and r.target_id = p_id and r.effect <> 'freeze' and r.parts is null
    and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) $$;
grant execute on function app.restricted(text, uuid) to app_user;
create or replace function app.frozen(p_account uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.restrictions r where r.target_kind = 'account' and r.target_id = p_account and r.parts is null
    and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) $$;
-- One act of an account: upload, release, comment (posts too) or change. A freeze without parts stops all four; what is public plays
-- on. Leaving is a hold of one's own and no bar to itself.
create function app.stopped(p_account uuid, p_act text) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.restrictions r where r.target_kind = 'account' and r.target_id = p_account and (r.parts is null or p_act = any (r.parts))
    and (p_act <> 'change' or r.source <> 'deletion') and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) $$;
revoke all on function app.stopped(uuid, text) from public;

create or replace function app.upload_limit_of(p_account uuid, out per_day integer, out paused_until timestamptz) language plpgsql stable set search_path = '' as $$
begin
  select max(s.paused_until) into paused_until from app.strikes s where s.account_id = p_account and s.voided_at is null and s.paused_until > now();
  if paused_until is not null or app.stopped(p_account, 'upload') or exists (select from app.channels c where c.owner_id = p_account and c.held) then per_day := 0;
  elsif exists (select from app.strikes s where s.account_id = p_account and s.voided_at is null and s.level = 'strike' and s.ends_at > now()) then per_day := 20;
  elsif exists (select from app.accounts a where a.id = p_account and a.created_at < now() - interval '30 days')
    and exists (select from app.dramas d where d.owner_id = p_account and d.published_at is not null)
    and not exists (select from app.strikes s where s.account_id = p_account and s.voided_at is null and s.ends_at > now()) then per_day := 500;
  else per_day := 100; end if;
end $$;
-- A new drama is the start of an upload; the pause of a strike and a channel off show stop both acts.
create or replace function app.guard_pause() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not app.stopped(new.owner_id, case tg_op when 'INSERT' then 'upload' else 'release' end)
    and not exists (select from app.strikes s where s.account_id = new.owner_id and s.voided_at is null and s.paused_until > now())
    and not exists (select from app.channels c where c.owner_id = new.owner_id and c.held) then return new; end if;
  if session_user = 'app_user' then raise exception 'uploads and releases are paused' using errcode = 'TS008'; end if;
  return null;                                                             -- the worker's release round passes over this one
end $$;
create function app.guard_words() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if app.stopped((to_jsonb(new) ->> tg_argv[0])::uuid, 'comment') then raise exception 'comments and posts are stopped' using errcode = 'TR032'; end if;
  return new;
end $$;
-- By name after comment_new, which lets a resend pass. Wiping one's own words stays open.
create trigger comment_stopped before insert on app.comments for each row when (session_user = 'app_user') execute function app.guard_words('account_id');
create trigger comment_stopped_edit before update of body on app.comments for each row
  when (session_user = 'app_user' and new.state <> 'deleted' and new.body <> old.body) execute function app.guard_words('account_id');
create trigger post_stopped before insert or update on app.posts for each row when (session_user = 'app_user' and new.state <> 'deleted') execute function app.guard_words('owner_id');
create function app.guard_change() returns trigger language plpgsql security definer set search_path = '' as $$
declare j jsonb := to_jsonb(case tg_op when 'DELETE' then old else new end);
begin
  if app.stopped(coalesce((j ->> 'owner_id')::uuid, (j ->> 'account_id')::uuid, (select c.owner_id from app.channels c where c.id = (j ->> 'channel_id')::uuid)), 'change') then
    raise exception 'changes are stopped' using errcode = 'TS003'; end if;
  return case tg_op when 'DELETE' then old else new end;
end $$;
create trigger guard_change before update of name, bio on app.channels for each row when (session_user = 'app_user') execute function app.guard_change();
create trigger guard_change before insert or update on app.handles for each row when (session_user = 'app_user') execute function app.guard_change();
create trigger guard_change before delete on app.dramas for each row when (session_user = 'app_user') execute function app.guard_change();
create trigger guard_change before delete on app.episodes for each row when (session_user = 'app_user') execute function app.guard_change();
create trigger guard_change before insert on app.deletions for each row when (session_user = 'app_user') execute function app.guard_change();

-- A comment that staff took away is out of every answer but its writer's own list. Neither an edit nor the creator's "show" touches held.
alter table app.comments add column held boolean not null default false;
create policy comments_held on app.comments as restrictive for select to app_user using (not held or account_id = (select app.me()));
create policy comments_program on app.comments for update to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
create or replace function app.count_comments() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_by integer := (tg_op <> 'DELETE' and new.state = 'shown' and not new.held)::integer - (tg_op <> 'INSERT' and old.state = 'shown' and not old.held)::integer;
  v_episode uuid := case when tg_op = 'DELETE' then old.episode_id else new.episode_id end;
  v_parent uuid := case when tg_op = 'DELETE' then old.parent_id else new.parent_id end;
begin
  if v_by <> 0 then
    insert into app.count_deltas values (v_episode, 'comments', v_by);
    if v_parent is not null then insert into app.count_deltas values (v_parent, 'replies', v_by); end if;
  end if;
  return null;
end $$;
drop trigger comment_recounted on app.comments;
create trigger comment_recounted after update on app.comments for each row when (old.state is distinct from new.state or old.held <> new.held) execute function app.count_comments();

-- Whose file it is, and what a person looks at when a file is held: its episode, or its drama for a cover or a trailer.
create or replace function app.owner_of(p_kind text, p_id uuid) returns uuid language sql stable set search_path = '' as $$
  select case p_kind when 'drama' then (select owner_id from app.dramas where id = p_id) when 'episode' then (select owner_id from app.episodes where id = p_id)
    when 'channel' then (select owner_id from app.channels where id = p_id) when 'account' then (select id from app.accounts where id = p_id)
    when 'comment' then (select account_id from app.comments where id = p_id) when 'file' then (select owner_id from app.media_assets where id = p_id) end $$;
create function app.about(p_kind text, p_id uuid, out kind text, out id uuid) language sql stable set search_path = '' as $$
  select case when p_kind <> 'file' then p_kind when m.episode_id is null then 'drama' else 'episode' end, case when p_kind <> 'file' then p_id else coalesce(m.episode_id, m.drama_id) end
    from (select) x left join app.media_assets m on p_kind = 'file' and m.id = p_id $$;

-- A cover or a trailer that is held leaves its drama, and the page shows its plain one; it comes back when nothing holds it and no
-- newer one took its place. Captions and sounds leave their package in the worker (0209).
create function app.settle_file(p_asset uuid) returns void language plpgsql set search_path = '' as $$
declare m app.media_assets; v_held boolean; v_shown boolean;
begin
  select * into m from app.media_assets where id = p_asset;
  if m.kind not in ('cover', 'trailer') then return; end if;
  select d.state = 'published' and not d.held and p_asset in (d.cover_id, d.trailer_id) into v_shown from app.dramas d where d.id = m.drama_id for update;
  v_held := app.restricted('file', p_asset);
  if v_held then
    update app.dramas set cover_id = nullif(cover_id, p_asset), trailer_id = nullif(trailer_id, p_asset) where id = m.drama_id and p_asset in (cover_id, trailer_id);
    if v_shown is not true then perform app.reseal(m.drama_id, p_asset); end if;                    -- else 0024 did it with the pointer
  elsif m.state = 'ready' and not exists (select from app.media_assets n where n.drama_id = m.drama_id and n.kind = m.kind and n.state = 'ready' and n.created_at > m.created_at) then
    update app.dramas set cover_id = p_asset where id = m.drama_id and m.kind = 'cover' and cover_id is null;
    update app.dramas set trailer_id = p_asset where id = m.drama_id and m.kind = 'trailer' and trailer_id is null;
  end if;
end $$;
create or replace function app.guard_files() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.cover_id is not null and new.cover_id is distinct from old.cover_id and (app.restricted('file', new.cover_id)
      or not exists (select from app.media_assets m where m.id = new.cover_id and m.drama_id = new.id and m.kind = 'cover' and m.state = 'ready')))
    or (new.trailer_id is not null and new.trailer_id is distinct from old.trailer_id and (app.restricted('file', new.trailer_id)
      or not exists (select from app.media_assets m where m.id = new.trailer_id and m.drama_id = new.id and m.kind = 'trailer' and m.state = 'ready'))) then
    raise exception 'not a ready file of this kind' using errcode = 'TR004';
  end if;
  return new;
end $$;
create or replace function app.settle_hold(p_kind text, p_id uuid) returns void language plpgsql set search_path = '' as $$
declare v_channel uuid;
begin
  case p_kind
    when 'episode' then
      perform from app.episodes where id = p_id for update;
      update app.episodes set held = app.restricted('episode', p_id) where id = p_id;
    when 'drama' then perform app.settle_dramas(array[p_id]);
    when 'comment' then
      perform from app.comments where id = p_id for update;
      update app.comments c set held = t.held, pinned = c.pinned and not t.held from (select app.restricted('comment', p_id) as held) t where c.id = p_id;
    when 'file' then perform app.settle_file(p_id);
    else
      select id into v_channel from app.channels where case p_kind when 'channel' then id else owner_id end = p_id for update;
      update app.channels c set held = t.held from (select app.restricted('channel', x.id) or app.restricted('account', x.owner_id) as held
        from app.channels x where x.id = v_channel) t where c.id = v_channel;
      perform app.settle_dramas(array(select id from app.dramas where channel_id = v_channel));
  end case;
end $$;
-- The notice names the episode or the drama, and its detail the part or the acts.
create or replace function app.restriction_changed() returns trigger language plpgsql security definer set search_path = '' as $$
declare v app.restrictions; a record;
begin
  if tg_table_name = 'restrictions' then v := new; else select * into v from app.restrictions where id = new.restriction_id; end if;
  if v.effect <> 'freeze' then perform app.settle_hold(v.target_kind, v.target_id); end if;
  -- The owner learns of it in the same step. A case about a child names no accusation.
  if v.source <> 'deletion' and to_jsonb(new) ->> 'why' is distinct from 'REPLACED' then
    a := app.about(v.target_kind, v.target_id);
    insert into app.notices (owner_id, kind, rule, target_kind, target_id, restriction_id, detail) select v.owner_id,
      case when tg_table_name = 'restriction_lifts' then 'lifted' when v.effect = 'freeze' then 'frozen' when v.effect = 'hold' then 'held'
        when v.rule = 'channel_end' then 'channel_ended' else 'removed' end,
      case when c.sealed or c.category = 'underage' then 'safety_review' else v.rule end, a.kind, a.id, v.id,
      case when v.effect = 'freeze' then array_to_string(v.parts, '_') when v.target_kind = 'file' then
        coalesce(split_part(v.parts[1], '/', 1), (select m.kind from app.media_assets m where m.id = v.target_id)) end from app.cases c where c.id = v.case_id;
  end if;
  return null;
end $$;
create or replace function app.restrict(p_kind text, p_id uuid, p_effect text, p_source text, p_rule text, p_case uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := app.owner_of(p_kind, p_id); v_id uuid; v_clock app.clocks; a record;
begin
  if v_owner is null then raise exception 'no such target' using errcode = 'TS001'; end if;
  if p_case is null and p_source <> 'deletion' then                        -- what a machine holds, a person looks at
    v_clock := app.clock(p_rule);
    if v_clock.category is null then raise exception 'no such rule' using errcode = '22023'; end if;
    a := app.about(p_kind, p_id);
    p_case := app.join_case(a.kind, a.id, v_clock);
  end if;
  insert into app.restrictions (target_kind, target_id, owner_id, effect, source, rule, case_id, by_id)
    values (p_kind, p_id, v_owner, p_effect, p_source, p_rule, p_case, case when p_source in ('staff', 'claim') then app.me() end) returning id into v_id;
  return v_id;
end $$;

-- VD-704.11. A second report of changed words keeps both, and so does the removal of words that nobody reported.
create function app.both_words(p_old text, p_new text) returns text language sql immutable set search_path = '' as $$
  select case when p_new is null or position(p_new in coalesce(p_old, '')) > 0 then p_old else left(concat_ws(E'\n', p_old, p_new), 8000) end $$;
create or replace function app.join_case(p_kind text, p_id uuid, p_clock app.clocks) returns uuid language plpgsql set search_path = '' as $$
declare v_id uuid; v_media uuid := (select e.media_id from app.episodes e where p_kind = 'episode' and e.id = p_id); v_words text := app.words_of(p_kind, p_id);
begin
  -- A case that is as grave already and knows the words needs no change, so a thousand reports a second never wait for one row.
  select c.id into v_id from app.cases c where c.target_kind = p_kind and c.target_id = p_id and c.media_id is not distinct from v_media
    and c.state in ('open', 'acknowledged') and c.rank <= p_clock.rank and c.due_at <= now() + p_clock.decide_in and app.both_words(c.seen, v_words) is not distinct from c.seen;
  if v_id is not null then return v_id; end if;
  insert into app.cases as c (target_kind, target_id, media_id, seen, category, clock_version, rank, sealed, outside, acknowledge_by, due_at)
    values (p_kind, p_id, v_media, v_words, p_clock.category, p_clock.version, p_clock.rank, p_clock.sealed,
      case when p_clock.sealed then 'to_assess' end, now() + p_clock.acknowledge_in, now() + p_clock.decide_in)
  on conflict (target_kind, target_id, media_id) where state in ('open', 'acknowledged') do update set
    acknowledge_by = least(c.acknowledge_by, excluded.acknowledge_by), due_at = least(c.due_at, excluded.due_at),
    category = case when excluded.rank < c.rank then excluded.category else c.category end,
    clock_version = case when excluded.rank < c.rank then excluded.clock_version else c.clock_version end,
    rank = least(c.rank, excluded.rank), sealed = c.sealed or excluded.sealed, outside = coalesce(c.outside, excluded.outside), seen = app.both_words(c.seen, excluded.seen),
    -- A graver report makes an older view of the case stale; a case that becomes sealed leaves its ordinary reviewer.
    version = c.version + (excluded.rank < c.rank)::integer,
    owner_id = case when excluded.sealed and not c.sealed then null else c.owner_id end
  returning id into v_id;
  return v_id;
end $$;

-- VD-703.03. Each file that a hold or a removal keeps off show, with its reason: of an episode the file its case is about. Somebody else may
-- hold the rights to the same work, so copyright binds the files of one account only.
create view app.held_files with (security_invoker = true) as
  select o.id as media_id, o.sha256, o.owner_id, r.id as restriction_id, r.rule, r.effect, r.case_id, r.created_at
    from app.restrictions r join app.cases c on c.id = r.case_id join app.media_assets o
      on (r.target_kind = 'episode' and o.episode_id = r.target_id and coalesce(c.media_id, o.id) = o.id) or (r.target_kind = 'drama' and o.drama_id = r.target_id) or (r.target_kind = 'file' and o.id = r.target_id)
   where r.effect <> 'freeze' and r.source <> 'deletion' and r.parts is null and not exists (select from app.restriction_lifts l where l.restriction_id = r.id);
-- Each try to bring such a file in again, shown on the case of the first reason. No key to the file: it goes before its try does.
create table app.hold_tries (
  media_id       uuid primary key,
  restriction_id uuid not null references app.restrictions (id),
  account_id     uuid not null references app.accounts (id),
  drama_id       uuid not null,
  door           text not null check (door in ('episode', 'replacement', 'trailer', 'cover')),
  created_at     timestamptz not null default now()
);
create index hold_tries_restriction_idx on app.hold_tries (restriction_id);
create index hold_tries_account_idx on app.hold_tries (account_id);
create function app.note_try(p_asset uuid, p_restriction uuid) returns text language plpgsql security definer set search_path = '' as $$
begin
  insert into app.hold_tries (media_id, restriction_id, account_id, drama_id, door) select m.id, p_restriction, m.owner_id, m.drama_id,
      case when m.kind = 'episode' and e.media_id is not null then 'replacement' else m.kind end
    from app.media_assets m left join app.episodes e on e.id = m.episode_id where m.id = p_asset on conflict do nothing;
  return (select 'HELD_' || upper(case when c.sealed or c.category = 'underage' then 'safety_review' else r.rule end)
    from app.restrictions r join app.cases c on c.id = r.case_id where r.id = p_restriction);
end $$;
-- Null: the door is open. Else the reason that its creator reads, and the try is written down. The worker asks when it knows the bytes, and
-- again at the end. What a drama or an episode shows already is no try: hold_twins sees to it.
create function app.held_door(p_asset uuid) returns text language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select h.restriction_id into v_id from app.media_assets m join app.held_files h on h.sha256 = m.sha256 and h.media_id <> m.id and (h.rule <> 'copyright' or h.owner_id = m.owner_id)
    where m.id = p_asset and not exists (select from app.episodes e where e.media_id = m.id) and not exists (select from app.dramas d where d.id = m.drama_id and m.id in (d.cover_id, d.trailer_id))
    order by h.created_at, h.restriction_id limit 1;
  return case when v_id is not null then app.note_try(p_asset, v_id) end;
end $$;
-- A cover may be a still of a held video: the prints that share a piece with it, for the worker's closer look.
create function app.held_prints(p_asset uuid, p_bands integer[]) returns table (restriction_id uuid, hashes bytea) language sql stable security definer set search_path = '' as $$
  select distinct on (f.seq) h.restriction_id, f.hashes from app.media_assets m, app.fingerprints f join app.held_files h on h.media_id = f.media_id
    where m.id = p_asset and f.seq in (select b.print_id from app.print_bands b where b.band = any (p_bands)) and (h.rule <> 'copyright' or h.owner_id = m.owner_id)
    order by f.seq, h.created_at, h.restriction_id limit 40 $$;
-- What lay in another place before its twin was held, public or not: the worker looks behind every new hold, and a person decides about each
-- place, once for each reason.
create function app.hold_twins(p_now timestamptz) returns integer language plpgsql security definer set search_path = '' as $$
declare t record; v_n integer := 0;
begin
  for t in select distinct on (m.drama_id, m.id, h.rule) x.kind, x.id, h.rule from app.held_files h join app.media_assets m on m.sha256 = h.sha256 and m.id <> h.media_id and m.state = 'ready'
      join app.dramas d on d.id = m.drama_id left join app.episodes e on e.media_id = m.id cross join lateral (select case when e.id is null then 'file' else 'episode' end as kind, coalesce(e.id, m.id) as id) x
    where h.created_at > p_now - interval '10 minutes' and (e.id is not null or m.id in (d.cover_id, d.trailer_id)) and (h.rule <> 'copyright' or h.owner_id = m.owner_id)
      and not exists (select from app.restrictions r left join app.restriction_lifts l on l.restriction_id = r.id
        where r.target_kind = x.kind and r.target_id = x.id and r.rule = h.rule and r.parts is null and coalesce(l.created_at, 'infinity') > h.created_at)
    order by m.drama_id, m.id, h.rule limit 20 loop
    perform app.restrict(t.kind, t.id, 'hold', 'match', t.rule, null);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- One order for whatever hides, shows or finishes a file: the drama, its episode, the file. A person's pass took them the other
-- way round, and one of the two lost its turn. "no key": a release that notes its drama's number meanwhile goes on.
create function app.lock_media(p_asset uuid) returns app.media_assets language plpgsql set search_path = '' as $$
declare m app.media_assets;
begin
  select * into m from app.media_assets where id = p_asset;
  perform from app.dramas where id = m.drama_id for no key update;
  perform from app.episodes where id = m.episode_id for no key update;
  select * into m from app.media_assets where id = p_asset for update;
  return m;
end $$;
create or replace function app.settle_media(p_asset uuid) returns text language plpgsql set search_path = '' as $$
declare m app.media_assets := app.lock_media(p_asset); v_verdict text := app.media_verdict(m.id, m.sha256); v_held text := app.held_door(m.id);
begin
  if m.id is null then raise no_data_found; end if;
  if v_held is not null then
    update app.media_jobs set package = m.package where asset_id = m.id and generation = m.generation;    -- the sweep takes it
    update app.media_assets set state = 'rejected', reason = v_held, package = null, digest = null, manifest = null, files = null, updated_at = now() where id = m.id;
    return 'rejected';
  end if;
  if v_verdict is distinct from 'pass' then
    update app.media_assets set state = 'review', updated_at = now(),
      reason = case when v_verdict = 'block' then 'SAFETY_BLOCKED'
        when 'away' = (select v.judge from app.safety_verdicts v where v.asset_id = m.id and v.sha256 = m.sha256 order by v.created_at desc, v.id desc limit 1)
          then 'JUDGE_AWAY' else 'SAFETY_REVIEW' end where id = m.id;
    return 'review';
  end if;
  update app.media_assets set state = 'ready', reason = null, updated_at = now() where id = m.id;
  -- An older upload that finishes late never replaces a newer one.
  update app.episodes e set media_id = m.id, updated_at = now() where e.id = m.episode_id and e.state <> 'removed'
    and exists (select from app.dramas d where d.id = e.drama_id and d.state <> 'removed')
    and not exists (select from app.media_assets n where n.id = e.media_id and n.created_at > m.created_at);
  update app.dramas d set cover_id = m.id, updated_at = now() where d.id = m.drama_id and m.kind = 'cover' and d.state <> 'removed' and not app.restricted('file', m.id)
    and not exists (select from app.media_assets n where n.id = d.cover_id and n.created_at > m.created_at);
  update app.dramas d set trailer_id = m.id, updated_at = now() where d.id = m.drama_id and m.kind = 'trailer' and d.state <> 'removed' and not app.restricted('file', m.id)
    and not exists (select from app.media_assets n where n.id = d.trailer_id and n.created_at > m.created_at);
  return 'ready';
end $$;
create or replace function app.decide_media(p_asset uuid, p_sha256 text, p_verdict text, p_staff uuid) returns text
  language plpgsql set search_path = '' as $$
declare m app.media_assets;
begin
  if p_verdict is null or p_verdict not in ('pass', 'block') then raise exception 'the verdict is pass or block' using errcode = '22023'; end if;
  m := app.lock_media(p_asset);
  if m.state is distinct from 'review' or m.sha256 is distinct from p_sha256 then return 'stale'; end if;
  if m.owner_id = p_staff then return 'self'; end if;
  insert into app.safety_verdicts (asset_id, sha256, verdict, judge, policy, worst, staff_id)
    values (m.id, m.sha256, p_verdict, 'staff', 'person', case p_verdict when 'block' then 1 else 0 end, p_staff);
  insert into app.audit_log (actor_kind, actor_ref, action, subject, detail)
    values ('operator', p_staff::text, 'media.decided', m.id::text, jsonb_build_object('verdict', p_verdict, 'sha256', m.sha256));
  if p_verdict = 'block' then
    update app.media_jobs set package = m.package where asset_id = m.id and generation = m.generation;
    update app.media_assets set state = 'rejected', reason = 'SAFETY_REJECTED', package = null, digest = null, manifest = null, files = null,
      updated_at = now() where id = m.id;
    return 'rejected';
  end if;
  if m.package is not null then return app.settle_media(m.id); end if;
  update app.media_assets set state = 'queued', reason = null, generation = m.generation + 1, updated_at = now() where id = m.id;
  insert into app.media_jobs (asset_id, generation) values (m.id, m.generation + 1);
  return 'queued';
end $$;

-- When one removal of a video ends and another stands, the video stays out: the print goes over to the case that still holds it.
create or replace function app.block_prints() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_case uuid;
begin
  if tg_table_name = 'restrictions' then
    update app.fingerprints f set case_id = new.case_id, reason = new.rule from app.media_assets m where m.id = f.media_id and f.case_id is null
      and new.target_id = case new.target_kind when 'episode' then m.episode_id when 'drama' then m.drama_id end;
    return null;
  end if;
  select r.case_id into v_case from app.restrictions r where r.id = new.restriction_id and r.effect = 'removal';
  if not exists (select from app.restrictions r where r.case_id = v_case and r.effect = 'removal' and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) then
    delete from app.fingerprints f where f.case_id = v_case and f.media_id is null;
    update app.fingerprints f set (case_id, reason) = (select h.case_id, h.rule from app.held_files h where h.media_id = f.media_id and h.effect = 'removal' order by h.created_at limit 1)
      where f.case_id = v_case;
  end if;
  return null;
end $$;

-- VD-704.01. p: {"kind": "cover" | "trailer"}, {"kind": "files", "paths": […]} or {"kind": "acts", "acts": […]}.
create function app.case_only(p_case uuid, p_version integer, p jsonb) returns boolean language plpgsql security definer set search_path = '' as $$
declare v app.cases := app.staff_case(p_case, p_version); v_id uuid; v_drama uuid; v_parts text[] := array(select jsonb_array_elements_text(coalesce(p -> 'paths', p -> 'acts', '[]')));
begin
  v_drama := case v.target_kind when 'drama' then v.target_id when 'episode' then (select e.drama_id from app.episodes e where e.id = v.target_id) end;
  case p ->> 'kind'
    when 'acts' then v_id := app.owner_of(v.target_kind, v.target_id);
    when 'cover' then select d.cover_id into v_id from app.dramas d where d.id = v_drama;
    when 'trailer' then select d.trailer_id into v_id from app.dramas d where d.id = v_drama;
    when 'files' then
      select m.id into v_id from app.episodes e join app.media_assets m on m.id = e.media_id where v.target_kind = 'episode' and e.id = v.target_id
        and not exists (select from unnest(v_parts) x where not exists (select from jsonb_object_keys(m.files) f where f = x or (x like '%/' and starts_with(f, x))));
  end case;
  if v_id is null or exists (select from app.claim_targets t where t.case_id = v.id and t.state = 'open') then
    raise exception 'no such part, or a claim that takes the whole' using errcode = 'TS004'; end if;
  update app.cases set part = jsonb_build_object('kind', case p ->> 'kind' when 'acts' then 'account' else 'file' end, 'id', v_id, 'parts', nullif(to_jsonb(v_parts), '[]')) where id = v.id;
  return true;
end $$;
create function app.restrict_part(v app.cases) returns void language sql set search_path = '' as $$
  insert into app.restrictions (target_kind, target_id, owner_id, effect, source, rule, case_id, by_id, parts)
    select p.kind, p.id, app.owner_of(p.kind, p.id), case p.kind when 'account' then 'freeze' else 'removal' end, 'staff', v.category, v.id, app.me(), p.parts
      from jsonb_to_record(v.part) as p (kind text, id uuid, parts text[]) $$;

-- VD-704.07. One person alone takes away neither a channel with more than 10,000 followers nor more dramas an hour than the rule says.
create policy counts_program on app.target_counts for select to owner_migrator using ((select app.by_program()));
create function app.needs_second(v app.cases) returns boolean language plpgsql set search_path = '' as $$
declare v_owner uuid := app.owner_of(v.target_kind, v.target_id); v_n integer := 1; v_most integer := (select min(r.most) from app.velocity_rules r where r.action = 'takedown');
begin
  if v.part is null and v.target_kind in ('channel', 'account') then
    if exists (select from app.channels c join app.target_counts t on t.target_id = c.id and t.metric = 'follows' where c.owner_id = v_owner and t.n > 10000) then return true; end if;
    select greatest(1, count(*)) into v_n from app.dramas d where d.owner_id = v_owner and d.state = 'published' and not d.held;
  end if;
  if v_n > v_most then return true; end if;
  for i in 1..v_n loop
    if app.velocity('takedown', jsonb_build_object('staff', app.me())) > 0 then return true; end if;
  end loop;
  return false;
end $$;
create or replace function app.case_decide(p_case uuid, p_version integer, p_decision text, p_strike boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare v app.cases := app.staff_case(p_case, p_version); v_claims boolean;
begin
  if v.state <> 'acknowledged' or (v.second_by is null and v.owner_id is distinct from app.me()) or (v.category = 'channel_end' and not app.has_role('senior')) then
    raise exception 'claim the case first' using errcode = 'TS004'; end if;
  if v.second_by is not null and (v.second_by = app.me() or not app.has_role('senior')) then
    raise exception 'another senior says yes or no' using errcode = 'TS004'; end if;
  if p_decision = 'remove' and v.target_kind = 'service' then raise exception 'nothing to remove' using errcode = 'TS004'; end if;
  if p_decision = 'label_ai' and v.target_kind not in ('drama', 'episode') then raise exception 'nothing to label' using errcode = 'TS004'; end if;
  if not app.has_role('senior') and exists (select from app.claim_targets t join app.claims x on x.id = t.claim_id where t.case_id = v.id and t.state = 'open' and x.hard) then
    raise exception 'a senior looks at this claimant' using errcode = 'TS003'; end if;                 -- 0037
  if p_decision = 'remove' and v.rank > 3 and v.second_by is null and app.needs_second(v) then
    update app.cases set second_by = app.me(), version = version + 1 where id = v.id;
    perform app.log_act('case.second', v.id, v.target_id, p_decision);
    return -(v.version + 1);
  end if;
  update app.cases set state = case when p_decision = 'remove' then 'decided' else 'closed' end, decision = p_decision, decided_at = now(),
    decided_by = app.me(), in_time = now() <= due_at, version = version + 1, seen = case when p_decision = 'remove' then app.both_words(seen, app.words_of(target_kind, target_id)) else seen end where id = v.id;
  v_claims := app.settle_claims(v, p_decision = 'remove');
  if p_decision = 'label_ai' then
    perform app.staff_label(coalesce((select e.drama_id from app.episodes e where v.target_kind = 'episode' and e.id = v.target_id), v.target_id), true, 'report');
  end if;
  if p_decision = 'remove' then
    if v.part is not null then perform app.restrict_part(v);
    elsif not v_claims then perform app.restrict(v.target_kind, v.target_id, 'removal', 'staff', v.category, v.id); end if;
    if v.sealed then perform app.restrict('account', app.owner_of(v.target_kind, v.target_id), 'freeze', 'staff', v.category, v.id); end if;
    if p_strike then perform app.give_strike(v); end if;
  end if;
  perform app.lift(r.id, case when p_decision = 'remove' then 'REPLACED' else 'CLEARED' end) from app.restrictions r where r.case_id = v.id and r.by_id is null;
  perform app.log_act('case.decide', v.id, v.target_id, p_decision || case when p_strike then '+strike' else '' end);
  return v.version + 1;
end $$;

-- VD-703.04. Every hold that a thing, what lies under it and what stands over it ever had, oldest first. The rule of a sealed case is for its own staff.
create function app.hold_history(p_kind text, p_id uuid) returns table (id uuid, kind text, "targetId" uuid, episode integer, effect text, source text, rule text, parts text[],
  "caseId" uuid, sealed boolean, "by" text, at timestamptz, "liftedAt" timestamptz, "liftedBy" text, why text) language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare v_child boolean := app.has_role('child_safety'); v_owner uuid := app.owner_of(p_kind, p_id);
begin
  if not app.has_role('reviewer', 'senior', 'child_safety') then raise exception 'staff only' using errcode = 'TS003'; end if;
  if v_owner is null then raise exception 'no such thing' using errcode = 'TS001'; end if;
  perform app.log_act('holds.read', null, p_id, p_kind);
  return query with d as (select x.id, x.channel_id from app.dramas x where case p_kind when 'drama' then x.id = p_id when 'channel' then x.channel_id = p_id
        when 'account' then x.owner_id = p_id when 'episode' then x.id = (select e.drama_id from app.episodes e where e.id = p_id) end),
      e as (select x.id, x.number from app.episodes x join d on d.id = x.drama_id where p_kind <> 'episode' or x.id = p_id),
      t (kind, id, n) as (select p_kind, p_id, null::integer union select 'account', v_owner, null union select 'channel', d.channel_id, null from d union select 'drama', d.id, null from d
        union select 'episode', e.id, e.number from e union select 'file', m.id, e.number from app.media_assets m left join e on e.id = m.episode_id where m.drama_id in (select d.id from d) and (m.episode_id is null or e.id is not null))
    select r.id, r.target_kind, r.target_id, max(t.n), r.effect, r.source, case when c.sealed and not v_child then 'safety_review' else r.rule end, r.parts,
        case when v_child or c.sealed is not true then r.case_id end, coalesce(c.sealed, false), a.name, r.created_at, l.created_at, b.name, l.why
      from app.restrictions r join t on t.kind = r.target_kind and t.id = r.target_id left join app.restriction_lifts l on l.restriction_id = r.id left join app.cases c on c.id = r.case_id
        left join app.staff_members a on a.account_id = r.by_id left join app.staff_members b on b.account_id = l.by_id
      where r.owner_id = v_owner group by r.id, c.id, a.name, b.name, l.restriction_id order by r.created_at, r.id limit 1000;
end $$;
-- What the case shows beside its reports (0035): the part it is about and the tries to bring the file in again.
create function app.case_tries(p_case uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('media', t.media_id, 'account', t.account_id, 'drama', t.drama_id, 'door', t.door, 'at', t.created_at) order by t.created_at), '[]')
    from app.hold_tries t join app.restrictions r on r.id = t.restriction_id join app.cases c on c.id = r.case_id
    where c.id = p_case and case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end $$;

-- A missing mark is set for comments and files too.
create or replace function app.check_holds() returns uuid[] language plpgsql security definer set search_path = '' as $$
begin
  perform app.settle_hold(r.target_kind, r.target_id) from app.restrictions r left join app.dramas d on r.target_kind = 'drama' and d.id = r.target_id
      left join app.episodes e on r.target_kind = 'episode' and e.id = r.target_id left join app.channels c on (r.target_kind = 'channel' and c.id = r.target_id) or (r.target_kind = 'account' and c.owner_id = r.target_id)
      left join app.comments m on r.target_kind = 'comment' and m.id = r.target_id
    where r.effect <> 'freeze' and not coalesce(d.held, e.held, c.held, m.held, true) and not exists (select from app.restriction_lifts l where l.restriction_id = r.id);
  perform app.settle_file(m.id) from app.restrictions r join app.media_assets m on r.target_kind = 'file' and m.id = r.target_id join app.dramas d on d.id = m.drama_id
    where r.parts is null and d.state = 'published' and not d.held and m.id in (d.cover_id, d.trailer_id) and not exists (select from app.restriction_lifts l where l.restriction_id = r.id);
  perform app.settle_dramas(array(select d.id from app.dramas d join app.channels c on c.id = d.channel_id where not d.held and (c.held or c.state <> 'active')));
  return array(select d.id from app.dramas d join app.channels c on c.id = d.channel_id where d.held and not c.held and c.state = 'active'
    and not exists (select from app.restrictions r where r.target_kind = 'drama' and r.target_id = d.id and r.effect <> 'freeze'
      and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) limit 100);
end $$;

-- The list outside the database says which part it was, and a restored database takes only that part.
create or replace function app.note_outside() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'restriction_lifts' and not exists (select from app.restrictions r where r.id = (to_jsonb(new) ->> 'restriction_id')::uuid and r.effect in ('removal', 'freeze')) then return null; end if;
  insert into app.outside_lines (kind, body) select tg_argv[0], case tg_argv[0]
    when 'removal' then jsonb_build_object('id', j ->> 'id', 'kind', j ->> 'target_kind', 'target', j ->> 'target_id', 'effect', j ->> 'effect', 'rule', j ->> 'rule', 'at', j ->> 'created_at', 'parts', j -> 'parts')
    when 'lift' then jsonb_build_object('id', j ->> 'restriction_id')
    when 'order' then (select jsonb_build_object('id', c.id, 'kind', c.target_kind, 'target', c.target_id, 'received', j ->> 'received_at', 'by', j ->> 'entered_by') from app.cases c where c.id = (j ->> 'case_id')::uuid)
    when 'deletion' then jsonb_build_object('id', j ->> 'id', 'account', j ->> 'account_id', 'receipt', j ->> 'receipt', 'state', j ->> 'state', 'asked', j ->> 'asked_at', 'erase', j ->> 'erase_at', 'due', j ->> 'due_at')
    else jsonb_build_object('id', j ->> 'id', 'account', j ->> 'account_id', 'purpose', j ->> 'purpose', 'edition', j ->> 'edition', 'locale', j ->> 'locale', 'said', j ->> 'said_at', 'at', j ->> 'created_at') end
    from (select to_jsonb(new) as j) x;
  return null;
end $$;
create or replace function app.replay_line(p_kind text, p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare v_id uuid := (p ->> 'id')::uuid; v_target uuid := (p ->> 'target')::uuid; v_done boolean := false; v_about record;
begin
  if p_kind = 'link' then return 'known'; end if;
  perform set_config('try.replay', 'on', true);
  if p_kind in ('removal', 'order') and app.owner_of(p ->> 'kind', v_target) is null
    or p_kind in ('deletion', 'consent') and not exists (select from app.accounts a where a.id = (p ->> 'account')::uuid)
    or p_kind = 'lift' and not exists (select from app.restrictions r where r.id = v_id) then return 'gone'; end if;
  if p_kind = 'removal' then
    if exists (select from app.restrictions r where r.id = v_id) then return 'known'; end if;
    v_about := app.about(p ->> 'kind', v_target);
    insert into app.restrictions (id, target_kind, target_id, owner_id, effect, source, rule, case_id, created_at, parts) values (v_id, p ->> 'kind', v_target, app.owner_of(p ->> 'kind', v_target),
      p ->> 'effect', 'restore', p ->> 'rule', app.join_case(v_about.kind, v_about.id, coalesce(app.clock(p ->> 'rule'), app.clock('other'))), (p ->> 'at')::timestamptz,
      nullif(array(select jsonb_array_elements_text(case jsonb_typeof(p -> 'parts') when 'array' then p -> 'parts' else '[]' end)), '{}'));
    v_done := true;
  elsif p_kind = 'lift' then v_done := app.lift(v_id, 'RESTORED');
  elsif p_kind = 'deletion' then v_done := app.replay_deletion(p);
  elsif p_kind = 'order' then
    insert into app.legal_orders (case_id, received_at, entered_by) select app.join_case(p ->> 'kind', v_target, app.clock('court_order')), (p ->> 'received')::timestamptz, (p ->> 'by')::uuid
      on conflict do nothing;
    v_done := found;
  elsif not exists (select from app.consents c where c.account_id = (p ->> 'account')::uuid and c.purpose = p ->> 'purpose' and c.created_at >= (p ->> 'at')::timestamptz) then
    insert into app.consents (id, account_id, purpose, given, edition, locale, said_at, created_at) values (v_id, (p ->> 'account')::uuid, p ->> 'purpose', false,
      (p ->> 'edition')::integer, p ->> 'locale', (p ->> 'said')::timestamptz, (p ->> 'at')::timestamptz);
    v_done := true;
  end if;
  return case when v_done then 'applied' else 'known' end;
end $$;

alter table app.hold_tries enable row level security; alter table app.hold_tries force row level security;
create policy hold_tries_program on app.hold_tries for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
create policy hold_tries_worker on app.hold_tries for select to app_worker using ((select app.worker_id()) is not null);
grant select on app.hold_tries to app_worker;
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, why) values ('hold_tries', 'account_id = $1', 'numbers only: which file came again and when');
alter table app.data_map force row level security;
do $$ declare f text; begin
  foreach f in array array['app.case_only(uuid, integer, jsonb)', 'app.hold_history(text, uuid)', 'app.case_tries(uuid)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
end $$;
revoke all on function app.guard_words(), app.guard_change(), app.about(text, uuid), app.settle_file(uuid), app.both_words(text, text), app.note_try(uuid, uuid), app.held_door(uuid),
  app.held_prints(uuid, integer[]), app.hold_twins(timestamptz), app.lock_media(uuid), app.restrict_part(app.cases), app.needs_second(app.cases) from public;
grant execute on function app.note_try(uuid, uuid), app.held_door(uuid), app.held_prints(uuid, integer[]), app.hold_twins(timestamptz), app.lock_media(uuid) to app_worker;
