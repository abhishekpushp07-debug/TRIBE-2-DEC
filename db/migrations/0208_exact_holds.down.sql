-- The way back stops at the first line while a single file is held: a removal is never lost in silence.
alter table app.restrictions drop constraint restrictions_target_kind_check,
  add constraint restrictions_target_kind_check check (target_kind in ('drama', 'episode', 'channel', 'comment', 'account'));
drop trigger guard_change on app.deletions;
drop trigger guard_change on app.episodes;
drop trigger guard_change on app.dramas;
drop trigger guard_change on app.handles;
drop trigger guard_change on app.channels;
drop trigger post_stopped on app.posts;
drop trigger comment_stopped_edit on app.comments;
drop trigger comment_stopped on app.comments;
drop trigger comment_recounted on app.comments;
create or replace function app.restricted(p_kind text, p_id uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.restrictions r where r.target_kind = p_kind and r.target_id = p_id and r.effect <> 'freeze'
    and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) $$;
create or replace function app.frozen(p_account uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.restrictions r where r.target_kind = 'account' and r.target_id = p_account
    and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) $$;
create or replace function app.upload_limit_of(p_account uuid, out per_day integer, out paused_until timestamptz) language plpgsql stable set search_path = '' as $$
begin
  select max(s.paused_until) into paused_until from app.strikes s where s.account_id = p_account and s.voided_at is null and s.paused_until > now();
  if paused_until is not null or app.frozen(p_account) or exists (select from app.channels c where c.owner_id = p_account and c.held) then per_day := 0;
  elsif exists (select from app.strikes s where s.account_id = p_account and s.voided_at is null and s.level = 'strike' and s.ends_at > now()) then per_day := 20;
  elsif exists (select from app.accounts a where a.id = p_account and a.created_at < now() - interval '30 days')
    and exists (select from app.dramas d where d.owner_id = p_account and d.published_at is not null)
    and not exists (select from app.strikes s where s.account_id = p_account and s.voided_at is null and s.ends_at > now()) then per_day := 500;
  else per_day := 100; end if;
end $$;
create or replace function app.guard_pause() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select l.per_day from app.upload_limit_of(new.owner_id) l) > 0 then return new; end if;
  if session_user = 'app_user' then raise exception 'uploads and releases are paused' using errcode = 'TS008'; end if;
  return null;                                                             -- the worker's release round passes over this one
end $$;
create or replace function app.count_comments() returns trigger language plpgsql security definer set search_path = '' as $$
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
create or replace function app.owner_of(p_kind text, p_id uuid) returns uuid language plpgsql stable set search_path = '' as $$
declare v uuid;
begin
  case p_kind
    when 'drama' then select owner_id into v from app.dramas where id = p_id;
    when 'episode' then select owner_id into v from app.episodes where id = p_id;
    when 'channel' then select owner_id into v from app.channels where id = p_id;
    when 'account' then select id into v from app.accounts where id = p_id;
    when 'comment' then
      if to_regclass('app.comments') is not null then execute 'select account_id from app.comments where id = $1' into v using p_id; end if;
    else null;
  end case;
  return v;
end $$;
create or replace function app.guard_files() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.cover_id is not null and new.cover_id is distinct from old.cover_id
      and not exists (select from app.media_assets m where m.id = new.cover_id and m.drama_id = new.id and m.kind = 'cover' and m.state = 'ready'))
    or (new.trailer_id is not null and new.trailer_id is distinct from old.trailer_id
      and not exists (select from app.media_assets m where m.id = new.trailer_id and m.drama_id = new.id and m.kind = 'trailer' and m.state = 'ready')) then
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
    when 'channel', 'account' then
      select id into v_channel from app.channels where case p_kind when 'channel' then id else owner_id end = p_id for update;
      update app.channels c set held = t.held from (select app.restricted('channel', x.id) or app.restricted('account', x.owner_id) as held
        from app.channels x where x.id = v_channel) t where c.id = v_channel;
      perform app.settle_dramas(array(select id from app.dramas where channel_id = v_channel));
    else null;                                                               -- comments: their own table asks app.restricted()
  end case;
end $$;
create or replace function app.restriction_changed() returns trigger language plpgsql security definer set search_path = '' as $$
declare v app.restrictions;
begin
  if tg_table_name = 'restrictions' then v := new; else select * into v from app.restrictions where id = new.restriction_id; end if;
  if v.effect <> 'freeze' then perform app.settle_hold(v.target_kind, v.target_id); end if;
  -- The owner learns of it in the same step. A case about a child names no accusation.
  if v.source <> 'deletion' and to_jsonb(new) ->> 'why' is distinct from 'REPLACED' then
    insert into app.notices (owner_id, kind, rule, target_kind, target_id, restriction_id) select v.owner_id,
      case when tg_table_name = 'restriction_lifts' then 'lifted' when v.effect = 'freeze' then 'frozen' when v.effect = 'hold' then 'held'
        when v.rule = 'channel_end' then 'channel_ended' else 'removed' end,
      case when c.sealed or c.category = 'underage' then 'safety_review' else v.rule end, v.target_kind, v.target_id, v.id from app.cases c where c.id = v.case_id;
  end if;
  return null;
end $$;
create or replace function app.restrict(p_kind text, p_id uuid, p_effect text, p_source text, p_rule text, p_case uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := app.owner_of(p_kind, p_id); v_id uuid; v_clock app.clocks;
begin
  if v_owner is null then raise exception 'no such target' using errcode = 'TS001'; end if;
  if p_case is null and p_source <> 'deletion' then                        -- what a machine holds, a person looks at
    v_clock := app.clock(p_rule);
    if v_clock.category is null then raise exception 'no such rule' using errcode = '22023'; end if;
    p_case := app.join_case(p_kind, p_id, v_clock);
  end if;
  insert into app.restrictions (target_kind, target_id, owner_id, effect, source, rule, case_id, by_id)
    values (p_kind, p_id, v_owner, p_effect, p_source, p_rule, p_case, case when p_source in ('staff', 'claim') then app.me() end) returning id into v_id;
  return v_id;
end $$;
create or replace function app.join_case(p_kind text, p_id uuid, p_clock app.clocks) returns uuid language plpgsql set search_path = '' as $$
declare v_id uuid; v_media uuid := (select e.media_id from app.episodes e where p_kind = 'episode' and e.id = p_id);
begin
  -- A case that is as grave already needs no change, so a thousand reports a second never wait for one row.
  select c.id into v_id from app.cases c where c.target_kind = p_kind and c.target_id = p_id and c.media_id is not distinct from v_media
    and c.state in ('open', 'acknowledged') and c.rank <= p_clock.rank and c.due_at <= now() + p_clock.decide_in;
  if v_id is not null then return v_id; end if;
  insert into app.cases as c (target_kind, target_id, media_id, seen, category, clock_version, rank, sealed, outside, acknowledge_by, due_at)
    values (p_kind, p_id, v_media, app.words_of(p_kind, p_id), p_clock.category, p_clock.version, p_clock.rank, p_clock.sealed,
      case when p_clock.sealed then 'to_assess' end, now() + p_clock.acknowledge_in, now() + p_clock.decide_in)
  on conflict (target_kind, target_id, media_id) where state in ('open', 'acknowledged') do update set
    acknowledge_by = least(c.acknowledge_by, excluded.acknowledge_by), due_at = least(c.due_at, excluded.due_at),
    category = case when excluded.rank < c.rank then excluded.category else c.category end,
    clock_version = case when excluded.rank < c.rank then excluded.clock_version else c.clock_version end,
    rank = least(c.rank, excluded.rank), sealed = c.sealed or excluded.sealed, outside = coalesce(c.outside, excluded.outside),
    -- A graver report makes an older view of the case stale; a case that becomes sealed leaves its ordinary reviewer.
    version = c.version + (excluded.rank < c.rank)::integer,
    owner_id = case when excluded.sealed and not c.sealed then null else c.owner_id end
  returning id into v_id;
  return v_id;
end $$;
create or replace function app.settle_media(p_asset uuid) returns text language plpgsql set search_path = '' as $$
declare m app.media_assets; v_verdict text;
begin
  select * into strict m from app.media_assets where id = p_asset for update;
  perform from app.dramas where id = m.drama_id for share; -- a removal that has begun is waited for and then seen
  v_verdict := app.media_verdict(m.id, m.sha256);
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
  update app.dramas d set cover_id = m.id, updated_at = now() where d.id = m.drama_id and m.kind = 'cover' and d.state <> 'removed'
    and not exists (select from app.media_assets n where n.id = d.cover_id and n.created_at > m.created_at);
  update app.dramas d set trailer_id = m.id, updated_at = now() where d.id = m.drama_id and m.kind = 'trailer' and d.state <> 'removed'
    and not exists (select from app.media_assets n where n.id = d.trailer_id and n.created_at > m.created_at);
  return 'ready';
end $$;
create or replace function app.decide_media(p_asset uuid, p_sha256 text, p_verdict text, p_staff uuid) returns text
  language plpgsql set search_path = '' as $$
declare m app.media_assets;
begin
  if p_verdict is null or p_verdict not in ('pass', 'block') then raise exception 'the verdict is pass or block' using errcode = '22023'; end if;
  select * into m from app.media_assets where id = p_asset for update;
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
    update app.fingerprints f set case_id = null, reason = null where f.case_id = v_case;
  end if;
  return null;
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
  if p_decision = 'remove' and v.rank > 3 and v.second_by is null and app.velocity('takedown', jsonb_build_object('staff', app.me())) > 0 then
    update app.cases set second_by = app.me(), version = version + 1 where id = v.id;
    perform app.log_act('case.second', v.id, v.target_id, p_decision);
    return -(v.version + 1);
  end if;
  update app.cases set state = case when p_decision = 'remove' then 'decided' else 'closed' end, decision = p_decision, decided_at = now(),
    decided_by = app.me(), in_time = now() <= due_at, version = version + 1 where id = v.id;
  v_claims := app.settle_claims(v, p_decision = 'remove');
  if p_decision = 'label_ai' then
    perform app.staff_label(coalesce((select e.drama_id from app.episodes e where v.target_kind = 'episode' and e.id = v.target_id), v.target_id), true, 'report');
  end if;
  if p_decision = 'remove' then
    if not v_claims then perform app.restrict(v.target_kind, v.target_id, 'removal', 'staff', v.category, v.id); end if;
    if v.sealed then perform app.restrict('account', app.owner_of(v.target_kind, v.target_id), 'freeze', 'staff', v.category, v.id); end if;
    if p_strike then perform app.give_strike(v); end if;
  end if;
  perform app.lift(r.id, case when p_decision = 'remove' then 'REPLACED' else 'CLEARED' end) from app.restrictions r where r.case_id = v.id and r.by_id is null;
  perform app.log_act('case.decide', v.id, v.target_id, p_decision || case when p_strike then '+strike' else '' end);
  return v.version + 1;
end $$;
create or replace function app.check_holds() returns uuid[] language plpgsql security definer set search_path = '' as $$
begin
  perform app.settle_hold(r.target_kind, r.target_id) from app.restrictions r left join app.dramas d on r.target_kind = 'drama' and d.id = r.target_id
      left join app.episodes e on r.target_kind = 'episode' and e.id = r.target_id left join app.channels c on (r.target_kind = 'channel' and c.id = r.target_id) or (r.target_kind = 'account' and c.owner_id = r.target_id)
    where r.effect <> 'freeze' and not coalesce(d.held, e.held, c.held, true) and not exists (select from app.restriction_lifts l where l.restriction_id = r.id);
  perform app.settle_dramas(array(select d.id from app.dramas d join app.channels c on c.id = d.channel_id where not d.held and (c.held or c.state <> 'active')));
  return array(select d.id from app.dramas d join app.channels c on c.id = d.channel_id where d.held and not c.held and c.state = 'active'
    and not exists (select from app.restrictions r where r.target_kind = 'drama' and r.target_id = d.id and r.effect <> 'freeze'
      and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) limit 100);
end $$;
create or replace function app.note_outside() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'restriction_lifts' and not exists (select from app.restrictions r where r.id = (to_jsonb(new) ->> 'restriction_id')::uuid and r.effect in ('removal', 'freeze')) then return null; end if;
  insert into app.outside_lines (kind, body) select tg_argv[0], case tg_argv[0]
    when 'removal' then jsonb_build_object('id', j ->> 'id', 'kind', j ->> 'target_kind', 'target', j ->> 'target_id', 'effect', j ->> 'effect', 'rule', j ->> 'rule', 'at', j ->> 'created_at')
    when 'lift' then jsonb_build_object('id', j ->> 'restriction_id')
    when 'order' then (select jsonb_build_object('id', c.id, 'kind', c.target_kind, 'target', c.target_id, 'received', j ->> 'received_at', 'by', j ->> 'entered_by') from app.cases c where c.id = (j ->> 'case_id')::uuid)
    when 'deletion' then jsonb_build_object('id', j ->> 'id', 'account', j ->> 'account_id', 'receipt', j ->> 'receipt', 'state', j ->> 'state', 'asked', j ->> 'asked_at', 'erase', j ->> 'erase_at', 'due', j ->> 'due_at')
    else jsonb_build_object('id', j ->> 'id', 'account', j ->> 'account_id', 'purpose', j ->> 'purpose', 'edition', j ->> 'edition', 'locale', j ->> 'locale', 'said', j ->> 'said_at', 'at', j ->> 'created_at') end
    from (select to_jsonb(new) as j) x;
  return null;
end $$;
create or replace function app.replay_line(p_kind text, p jsonb) returns text language plpgsql security definer set search_path = '' as $$
declare v_id uuid := (p ->> 'id')::uuid; v_target uuid := (p ->> 'target')::uuid; v_done boolean := false;
begin
  if p_kind = 'link' then return 'known'; end if;
  perform set_config('try.replay', 'on', true);
  if p_kind in ('removal', 'order') and app.owner_of(p ->> 'kind', v_target) is null
    or p_kind in ('deletion', 'consent') and not exists (select from app.accounts a where a.id = (p ->> 'account')::uuid)
    or p_kind = 'lift' and not exists (select from app.restrictions r where r.id = v_id) then return 'gone'; end if;
  if p_kind = 'removal' then
    if exists (select from app.restrictions r where r.id = v_id) then return 'known'; end if;
    insert into app.restrictions (id, target_kind, target_id, owner_id, effect, source, rule, case_id, created_at) values (v_id, p ->> 'kind', v_target, app.owner_of(p ->> 'kind', v_target),
      p ->> 'effect', 'restore', p ->> 'rule', app.join_case(p ->> 'kind', v_target, coalesce(app.clock(p ->> 'rule'), app.clock('other'))), (p ->> 'at')::timestamptz);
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
create trigger comment_recounted after update on app.comments for each row when (old.state is distinct from new.state) execute function app.count_comments();
revoke execute on function app.restricted(text, uuid) from app_user;
drop policy counts_program on app.target_counts;
drop policy comments_program on app.comments;
drop policy comments_held on app.comments;
drop function app.case_tries(uuid), app.hold_history(text, uuid), app.case_only(uuid, integer, jsonb), app.restrict_part(app.cases), app.needs_second(app.cases),
  app.hold_twins(timestamptz), app.held_prints(uuid, integer[]), app.held_door(uuid), app.note_try(uuid, uuid), app.lock_media(uuid), app.settle_file(uuid), app.about(text, uuid), app.both_words(text, text), app.guard_change(), app.guard_words(), app.stopped(uuid, text);
drop table app.hold_tries;
drop view app.held_files;
alter table app.data_map no force row level security;
delete from app.data_map where relation = 'hold_tries';
alter table app.data_map force row level security;
alter table app.comments drop column held;
alter table app.cases drop column part;
alter table app.restrictions drop column parts;
