-- The way back stops at the first line while a single file is held: a removal is never lost in silence.
-- One line of a long function changes in place, so its newest body stays, whoever wrote it. A line that is not there stops this.
create or replace function pg_temp.mend(p_function text, p_old text, p_new text) returns void language plpgsql as $$
declare v text := pg_get_functiondef(p_function::regprocedure);
begin
  if position(p_old in v) = 0 then raise exception '% has no such line: %', p_function, p_old; end if;
  execute replace(v, p_old, p_new);
end $$;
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
select pg_temp.mend('app.replay_line(text, jsonb)', $q$(select app.join_case(a.kind, a.id, coalesce(app.clock(p ->> 'rule'), app.clock('other'))) from app.about(p ->> 'kind', v_target) a), (p ->> 'at')::timestamptz,
      nullif(array(select jsonb_array_elements_text(case jsonb_typeof(p -> 'parts') when 'array' then p -> 'parts' else '[]' end)), '{}'));$q$,
  $q$app.join_case(p ->> 'kind', v_target, coalesce(app.clock(p ->> 'rule'), app.clock('other'))), (p ->> 'at')::timestamptz);$q$);
select pg_temp.mend('app.replay_line(text, jsonb)', 'rule, case_id, created_at, parts) values',
  'rule, case_id, created_at) values');
select pg_temp.mend('app.note_outside()', $q$'at', j ->> 'created_at', 'parts', j -> 'parts')
    when 'lift'$q$,
  $q$'at', j ->> 'created_at')
    when 'lift'$q$);
select pg_temp.mend('app.check_holds()', $q$  perform app.settle_file(m.id) from app.restrictions r join app.media_assets m on r.target_kind = 'file' and m.id = r.target_id join app.dramas d on d.id = m.drama_id
    where r.parts is null and d.state = 'published' and not d.held and m.id in (d.cover_id, d.trailer_id) and not exists (select from app.restriction_lifts l where l.restriction_id = r.id);
  perform app.settle_dramas($q$,
  '  perform app.settle_dramas(');
select pg_temp.mend('app.check_holds()', 'coalesce(d.held, e.held, c.held, m.held, true)',
  'coalesce(d.held, e.held, c.held, true)');
select pg_temp.mend('app.check_holds()', $q$and c.owner_id = r.target_id)
      left join app.comments m on r.target_kind = 'comment' and m.id = r.target_id
$q$,
  $q$and c.owner_id = r.target_id)
$q$);
select pg_temp.mend('app.case_decide(uuid, integer, text, boolean)', $q$    if v.part is not null then perform app.restrict_part(v);
    elsif not v_claims then$q$,
  '    if not v_claims then');
select pg_temp.mend('app.case_decide(uuid, integer, text, boolean)', $q$in_time = now() <= due_at, seen = case when p_decision = 'remove' then app.both_words(seen, app.words_of(target_kind, target_id)) else seen end,$q$,
  'in_time = now() <= due_at,');
select pg_temp.mend('app.case_decide(uuid, integer, text, boolean)', 'app.needs_second(v) then',
  $q$app.velocity('takedown', jsonb_build_object('staff', app.me())) > 0 then$q$);
select pg_temp.mend('app.block_prints()', $q$set (case_id, reason) = (select h.case_id, h.rule from app.held_files h where h.media_id = f.media_id and h.effect = 'removal' order by h.created_at limit 1)
      where$q$,
  'set case_id = null, reason = null where');
select pg_temp.mend('app.decide_media(uuid, text, text, uuid)', $q$  m := app.lock_media(p_asset);
$q$,
  $q$  select * into m from app.media_assets where id = p_asset for update;
$q$);
select pg_temp.mend('app.settle_media(uuid)', $q$m.kind = 'trailer' and not app.restricted('file', m.id) and$q$,
  $q$m.kind = 'trailer' and$q$);
select pg_temp.mend('app.settle_media(uuid)', $q$m.kind = 'cover' and not app.restricted('file', m.id) and$q$,
  $q$m.kind = 'cover' and$q$);
select pg_temp.mend('app.settle_media(uuid)', $q$  v_held := app.held_door(m.id);
  if v_held is not null then
    update app.media_jobs set package = m.package where asset_id = m.id and generation = m.generation;    -- the sweep takes it
    update app.media_assets set state = 'rejected', reason = v_held, package = null, digest = null, manifest = null, files = null, updated_at = now() where id = m.id;
    return 'rejected';
  end if;
$q$,
  $q$  perform from app.dramas where id = m.drama_id for share; -- a removal that has begun is waited for and then seen
$q$);
select pg_temp.mend('app.settle_media(uuid)', $q$  m := app.lock_media(p_asset);
  if m.id is null then raise no_data_found; end if;
$q$,
  $q$  select * into strict m from app.media_assets where id = p_asset for update;
$q$);
select pg_temp.mend('app.settle_media(uuid)', 'v_verdict text; v_held text;',
  'v_verdict text;');
select pg_temp.mend('app.join_case(text, uuid, app.clocks)', 'outside = coalesce(c.outside, excluded.outside), seen = app.both_words(c.seen, excluded.seen),',
  'outside = coalesce(c.outside, excluded.outside),');
select pg_temp.mend('app.join_case(text, uuid, app.clocks)', $q$c.due_at <= now() + p_clock.decide_in
    and app.both_words(c.seen, app.words_of(p_kind, p_id)) is not distinct from c.seen;$q$,
  'c.due_at <= now() + p_clock.decide_in;');
select pg_temp.mend('app.restrict(text, uuid, text, text, text, uuid)', '(select app.join_case(a.kind, a.id, v_clock) from app.about(p_kind, p_id) a);',
  'app.join_case(p_kind, p_id, v_clock);');
select pg_temp.mend('app.restriction_changed()', $q$a.kind, a.id, v.id,
      case when v.effect = 'freeze' then array_to_string(v.parts, '_') when v.target_kind = 'file' then
        coalesce(split_part(v.parts[1], '/', 1), (select m.kind from app.media_assets m where m.id = v.target_id)) end from app.about(v.target_kind, v.target_id) a, app.cases c where$q$,
  'v.target_kind, v.target_id, v.id from app.cases c where');
select pg_temp.mend('app.restriction_changed()', 'target_id, restriction_id, detail) select',
  'target_id, restriction_id) select');
select pg_temp.mend('app.settle_hold(text, uuid)', $q$    when 'comment' then
      perform from app.comments where id = p_id for update;
      update app.comments c set held = t.held, pinned = c.pinned and not t.held from (select app.restricted('comment', p_id) as held) t where c.id = p_id;
    when 'file' then perform app.settle_file(p_id);
    else null;$q$,
  '    else null;');
select pg_temp.mend('app.owner_of(text, uuid)', $q$    when 'file' then select owner_id into v from app.media_assets where id = p_id;
    else null;$q$,
  '    else null;');
select pg_temp.mend('app.count_comments()', $q$old.state = 'shown' and not old.held)::integer$q$,
  $q$old.state = 'shown')::integer$q$);
select pg_temp.mend('app.count_comments()', $q$new.state = 'shown' and not new.held)::integer$q$,
  $q$new.state = 'shown')::integer$q$);
select pg_temp.mend('app.upload_limit_of(uuid)', $q$app.stopped(p_account, 'upload')$q$,
  'app.frozen(p_account)');
create or replace function app.restricted(p_kind text, p_id uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.restrictions r where r.target_kind = p_kind and r.target_id = p_id and r.effect <> 'freeze'
    and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) $$;
create or replace function app.frozen(p_account uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.restrictions r where r.target_kind = 'account' and r.target_id = p_account
    and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) $$;
create or replace function app.guard_pause() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select l.per_day from app.upload_limit_of(new.owner_id) l) > 0 then return new; end if;
  if session_user = 'app_user' then raise exception 'uploads and releases are paused' using errcode = 'TS008'; end if;
  return null;                                                             -- the worker's release round passes over this one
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
