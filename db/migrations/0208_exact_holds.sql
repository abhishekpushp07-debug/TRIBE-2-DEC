-- VD-703, VD-704.01, .07, .11 · What exactly is held: one act of an account, one file or a part of it, one comment. And the same file
-- at another door, one order of locks for whatever hides, shows or finishes a file, and a second person for the big removals.

-- One line of a long function changes in place, so its newest body stays, whoever wrote it. A line that is not there stops this.
create or replace function pg_temp.mend(p_function text, p_old text, p_new text) returns void language plpgsql as $$
declare v text := pg_get_functiondef(p_function::regprocedure);
begin
  if position(p_old in v) = 0 then raise exception '% has no such line: %', p_function, p_old; end if;
  execute replace(v, p_old, p_new);
end $$;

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

select pg_temp.mend('app.upload_limit_of(uuid)', 'app.frozen(p_account)',
  $q$app.stopped(p_account, 'upload')$q$);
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
select pg_temp.mend('app.count_comments()', $q$new.state = 'shown')::integer$q$,
  $q$new.state = 'shown' and not new.held)::integer$q$);
select pg_temp.mend('app.count_comments()', $q$old.state = 'shown')::integer$q$,
  $q$old.state = 'shown' and not old.held)::integer$q$);
drop trigger comment_recounted on app.comments;
create trigger comment_recounted after update on app.comments for each row when (old.state is distinct from new.state or old.held <> new.held) execute function app.count_comments();

-- Whose file it is, and what a person looks at when a file is held: its episode, or its drama for a cover or a trailer.
select pg_temp.mend('app.owner_of(text, uuid)', '    else null;',
  $q$    when 'file' then select owner_id into v from app.media_assets where id = p_id;
    else null;$q$);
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
select pg_temp.mend('app.settle_hold(text, uuid)', '    else null;',
  $q$    when 'comment' then
      perform from app.comments where id = p_id for update;
      update app.comments c set held = t.held, pinned = c.pinned and not t.held from (select app.restricted('comment', p_id) as held) t where c.id = p_id;
    when 'file' then perform app.settle_file(p_id);
    else null;$q$);
-- The notice names the episode or the drama, and its detail the part or the acts.
select pg_temp.mend('app.restriction_changed()', 'target_id, restriction_id) select',
  'target_id, restriction_id, detail) select');
select pg_temp.mend('app.restriction_changed()', 'v.target_kind, v.target_id, v.id from app.cases c where',
  $q$a.kind, a.id, v.id,
      case when v.effect = 'freeze' then array_to_string(v.parts, '_') when v.target_kind = 'file' then
        coalesce(split_part(v.parts[1], '/', 1), (select m.kind from app.media_assets m where m.id = v.target_id)) end from app.about(v.target_kind, v.target_id) a, app.cases c where$q$);
select pg_temp.mend('app.restrict(text, uuid, text, text, text, uuid)', 'app.join_case(p_kind, p_id, v_clock);',
  '(select app.join_case(a.kind, a.id, v_clock) from app.about(p_kind, p_id) a);');

-- VD-704.11. A second report of changed words keeps both, and so does the removal of words that nobody reported.
create function app.both_words(p_old text, p_new text) returns text language sql immutable set search_path = '' as $$
  select case when p_new is null or position(p_new in coalesce(p_old, '')) > 0 then p_old else left(concat_ws(E'\n', p_old, p_new), 8000) end $$;
select pg_temp.mend('app.join_case(text, uuid, app.clocks)', 'c.due_at <= now() + p_clock.decide_in;',
  $q$c.due_at <= now() + p_clock.decide_in
    and app.both_words(c.seen, app.words_of(p_kind, p_id)) is not distinct from c.seen;$q$);
select pg_temp.mend('app.join_case(text, uuid, app.clocks)', 'outside = coalesce(c.outside, excluded.outside),',
  'outside = coalesce(c.outside, excluded.outside), seen = app.both_words(c.seen, excluded.seen),');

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
select pg_temp.mend('app.settle_media(uuid)', 'v_verdict text;',
  'v_verdict text; v_held text;');
select pg_temp.mend('app.settle_media(uuid)', $q$  select * into strict m from app.media_assets where id = p_asset for update;
$q$,
  $q$  m := app.lock_media(p_asset);
  if m.id is null then raise no_data_found; end if;
$q$);
select pg_temp.mend('app.settle_media(uuid)', $q$  perform from app.dramas where id = m.drama_id for share; -- a removal that has begun is waited for and then seen
$q$,
  $q$  v_held := app.held_door(m.id);
  if v_held is not null then
    update app.media_jobs set package = m.package where asset_id = m.id and generation = m.generation;    -- the sweep takes it
    update app.media_assets set state = 'rejected', reason = v_held, package = null, digest = null, manifest = null, files = null, updated_at = now() where id = m.id;
    return 'rejected';
  end if;
$q$);
select pg_temp.mend('app.settle_media(uuid)', $q$m.kind = 'cover' and$q$,
  $q$m.kind = 'cover' and not app.restricted('file', m.id) and$q$);
select pg_temp.mend('app.settle_media(uuid)', $q$m.kind = 'trailer' and$q$,
  $q$m.kind = 'trailer' and not app.restricted('file', m.id) and$q$);
select pg_temp.mend('app.decide_media(uuid, text, text, uuid)', $q$  select * into m from app.media_assets where id = p_asset for update;
$q$,
  $q$  m := app.lock_media(p_asset);
$q$);

-- When one removal of a video ends and another stands, the video stays out: the print goes over to the case that still holds it.
select pg_temp.mend('app.block_prints()', 'set case_id = null, reason = null where',
  $q$set (case_id, reason) = (select h.case_id, h.rule from app.held_files h where h.media_id = f.media_id and h.effect = 'removal' order by h.created_at limit 1)
      where$q$);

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
select pg_temp.mend('app.case_decide(uuid, integer, text, boolean)', $q$app.velocity('takedown', jsonb_build_object('staff', app.me())) > 0 then$q$,
  'app.needs_second(v) then');
select pg_temp.mend('app.case_decide(uuid, integer, text, boolean)', 'in_time = now() <= due_at,',
  $q$in_time = now() <= due_at, seen = case when p_decision = 'remove' then app.both_words(seen, app.words_of(target_kind, target_id)) else seen end,$q$);
select pg_temp.mend('app.case_decide(uuid, integer, text, boolean)', '    if not v_claims then',
  $q$    if v.part is not null then perform app.restrict_part(v);
    elsif not v_claims then$q$);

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
select pg_temp.mend('app.check_holds()', $q$and c.owner_id = r.target_id)
$q$,
  $q$and c.owner_id = r.target_id)
      left join app.comments m on r.target_kind = 'comment' and m.id = r.target_id
$q$);
select pg_temp.mend('app.check_holds()', 'coalesce(d.held, e.held, c.held, true)',
  'coalesce(d.held, e.held, c.held, m.held, true)');
select pg_temp.mend('app.check_holds()', '  perform app.settle_dramas(',
  $q$  perform app.settle_file(m.id) from app.restrictions r join app.media_assets m on r.target_kind = 'file' and m.id = r.target_id join app.dramas d on d.id = m.drama_id
    where r.parts is null and d.state = 'published' and not d.held and m.id in (d.cover_id, d.trailer_id) and not exists (select from app.restriction_lifts l where l.restriction_id = r.id);
  perform app.settle_dramas($q$);

-- The list outside the database says which part it was, and a restored database takes only that part.
select pg_temp.mend('app.note_outside()', $q$'at', j ->> 'created_at')
    when 'lift'$q$,
  $q$'at', j ->> 'created_at', 'parts', j -> 'parts')
    when 'lift'$q$);
select pg_temp.mend('app.replay_line(text, jsonb)', 'rule, case_id, created_at) values',
  'rule, case_id, created_at, parts) values');
select pg_temp.mend('app.replay_line(text, jsonb)', $q$app.join_case(p ->> 'kind', v_target, coalesce(app.clock(p ->> 'rule'), app.clock('other'))), (p ->> 'at')::timestamptz);$q$,
  $q$(select app.join_case(a.kind, a.id, coalesce(app.clock(p ->> 'rule'), app.clock('other'))) from app.about(p ->> 'kind', v_target) a), (p ->> 'at')::timestamptz,
      nullif(array(select jsonb_array_elements_text(case jsonb_typeof(p -> 'parts') when 'array' then p -> 'parts' else '[]' end)), '{}'));$q$);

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
