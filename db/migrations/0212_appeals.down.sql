create or replace function pg_temp.mend(p_function text, p_old text, p_new text) returns void language plpgsql as $$
declare v text := pg_get_functiondef(p_function::regprocedure);
begin
  if position(p_old in v) = 0 then raise exception '% has no such line: %', p_function, p_old; end if;
  execute replace(v, p_old, p_new);
end $$;
drop function app.duty_save(date, jsonb);
drop table app.duty_days;
alter table app.data_map no force row level security;
delete from app.data_map where relation = 'duty_days';
alter table app.data_map force row level security;
select pg_temp.mend('app.forget_words(timestamptz)', $q$update app.appeals a set text = null from app.notices n where n.id = a.notice_id and a.text is not null and a.decided_at < p_now - interval '180 days'
    and not app.kept_by_law(a.owner_id, case n.target_kind when 'drama' then n.target_id end, case n.target_kind when 'episode' then n.target_id end);$q$,
  $q$update app.appeals set text = '(erased)' where case_id = any (v_ids);$q$);
select pg_temp.mend('app.case_file(uuid)', $q$'text', case when app.me() in (a.first_by, a.also_by) is not true then a.text end, 'outcome'$q$, $q$'text', a.text, 'outcome'$q$);
select pg_temp.mend('app.staff_rate(uuid, text, text[])', $q$target_id, detail, was) values (v.owner_id, 'rated', 'age_rating', 'drama', p_drama, p_rating,
    jsonb_build_object('rating', v.rating, 'descriptors', v.descriptors, 'floor', v.rating_floor))$q$,
  $q$target_id, detail) values (v.owner_id, 'rated', 'age_rating', 'drama', p_drama, p_rating)$q$);
select pg_temp.mend('app.give_strike(app.cases)', 's.paused_until, s.id from app.strikes s where s.id = v_id', 's.paused_until from app.strikes s where s.id = v_id');
select pg_temp.mend('app.give_strike(app.cases)', 'target_id, until, strike_id)', 'target_id, until)');
drop function app.still_held(text, uuid), app.end_appeals(timestamptz), app.appeal_decide(uuid, text, text, text[]), app.look_again(app.appeals), app.unrate(app.notices),
  app.keep_rated(app.appeals, app.notices, text, text[]), app.appeal_list(), app.appeal_take(uuid), app.reads_sealed(), app.appeal_free(app.appeals, uuid, boolean[]), app.appeal_open(uuid),
  app.appeal_card(app.appeals), app.appeal_row(app.appeals), app.appeal_for(uuid, text), app.second_look(text), app.report_state(text), app.stands(app.notices);
-- What the old form cannot hold goes with it.
alter table app.appeals no force row level security;
delete from app.appeals where num_nulls(restriction_id, case_id, first_by, text) > 0 or outcome = 'rated' or (outcome is not null and decided_by is null);
drop policy appeals_ring on app.appeals;
revoke update (rang_at) on app.appeals from app_worker;
drop index app.appeals_open_idx, app.appeals_words_idx;
alter table app.appeals
  drop constraint appeals_outcome_check, drop constraint appeals_end_check, drop constraint appeals_other_person_check,
  drop column notice_id, drop column report_id, drop column also_by, drop column taken_by, drop column taken_until, drop column rang_at,
  alter column restriction_id set not null, alter column case_id set not null, alter column owner_id set not null, alter column first_by set not null, alter column text set not null,
  add constraint appeals_outcome_check check (outcome in ('upheld', 'overturned')),
  add constraint appeals_check check (decided_by <> first_by and decided_by <> owner_id),
  add constraint appeals_check1 check ((outcome is null) = (decided_by is null)),
  force row level security;
create index appeals_open_idx on app.appeals (due_at) where outcome is null;
alter table app.notices no force row level security;
delete from app.notices where kind in ('strike_lifted', 'rating_lifted', 'appeal_rated', 'release_held');
do $$ declare v_kinds text := (select pg_get_constraintdef(oid) from pg_constraint where conname = 'notices_kind_check'); begin
  alter table app.notices drop constraint notices_kind_check;
  execute 'alter table app.notices add constraint notices_kind_check '
    || replace(v_kinds, '''strike_lifted''::text, ''rating_lifted''::text, ''appeal_rated''::text, ''release_held''::text, ', '');
end $$;
alter table app.notices drop column strike_id, drop column was, force row level security;
create or replace function app.appeal_until(p_kind text, p_at timestamptz) returns timestamptz language sql stable set search_path = '' as $$
  select case when p_kind in ('warning', 'strike') then ((p_at at time zone 'Asia/Kolkata') + interval '6 months') at time zone 'Asia/Kolkata'
    when p_kind in ('held', 'removed', 'frozen', 'channel_ended', 'labelled', 'rated') then p_at + interval '365 days' end $$;
create or replace function app.appeal_state(n app.notices) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce(a.outcome, 'open') from app.appeals a where a.restriction_id = n.restriction_id),
    case when n.kind in ('removed', 'channel_ended') and app.appeal_until(n.kind, n.created_at) > now()
      and exists (select from app.restrictions r where r.id = n.restriction_id and r.by_id is not null)
      and not exists (select from app.restriction_lifts l where l.restriction_id = n.restriction_id) then 'possible' end)
  where n.owner_id = app.me() $$;
select pg_temp.mend('app.appeal_lines(uuid, text, uuid)', 'if lines = 0 then id := app.appeal(coalesce(p_line, p_notice), p_text); lines := 1; end if;',
  $q$if lines = 0 then raise exception 'no appeal is open for this' using errcode = 'TS004'; end if;$q$);
select pg_temp.mend('app.tell_owner()', 'new.at_second := coalesce(new.at_second, ', 'new.at_second := coalesce(');
select pg_temp.mend('app.tell_owner()', 'coalesce(v_seen, new.episode_id, case', 'coalesce(v_seen, case');
create or replace function app.appeal(p_notice uuid, p_text text) returns uuid language plpgsql security definer set search_path = '' as $$
declare n app.notices; r app.restrictions; v_id uuid;
begin
  select * into n from app.notices where id = p_notice and owner_id = app.me();
  if n.id is null then raise exception 'no such notice' using errcode = 'TS001'; end if;
  select * into r from app.restrictions where id = n.restriction_id for update;                    -- two phones at once
  if n.kind not in ('removed', 'channel_ended') or r.by_id is null or n.created_at < now() - interval '365 days'
     or exists (select from app.appeals a where a.restriction_id = r.id) or exists (select from app.restriction_lifts l where l.restriction_id = r.id) then
    raise exception 'no appeal is open for this' using errcode = 'TS004'; end if;
  insert into app.appeals (restriction_id, case_id, owner_id, first_by, text, due_at) values (r.id, r.case_id, r.owner_id, r.by_id, p_text, now() + interval '7 days') returning id into v_id;
  update app.cases set state = 'appealed', due_at = now() + interval '7 days', version = version + 1 where id = r.case_id and state = 'decided';
  return v_id;
end $$;
create function app.appeal_list() returns table (id uuid, "caseId" uuid, kind text, "targetId" uuid, category text, "createdAt" timestamptz, "dueAt" timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, a.case_id, r.target_kind, r.target_id, c.category, a.created_at, a.due_at
    from app.appeals a join app.restrictions r on r.id = a.restriction_id join app.cases c on c.id = a.case_id
   where a.outcome is null and app.me() not in (a.first_by, a.owner_id) and case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end
   order by a.due_at, a.id limit 100 $$;
create function app.appeal_decide(p_appeal uuid, p_outcome text) returns boolean language plpgsql security definer set search_path = '' as $$
declare a app.appeals; c app.cases;
begin
  select * into a from app.appeals where id = p_appeal for update;
  select * into c from app.cases where id = a.case_id for update;
  if c.id is null or not (case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end) then
    raise exception 'no such appeal' using errcode = 'TS001'; end if;
  if app.me() in (a.first_by, a.owner_id) or exists (select from app.reports r where r.case_id = c.id and r.reporter_id = app.me()) then
    raise exception 'another person decides this' using errcode = 'TS003'; end if;
  if a.outcome is not null then raise exception 'already decided' using errcode = 'TS004'; end if;
  update app.appeals set outcome = p_outcome, decided_by = app.me(), decided_at = now() where id = a.id;
  if p_outcome = 'overturned' then
    perform app.lift(r.id, 'APPEAL') from app.restrictions r where r.id = a.restriction_id or (r.case_id = c.id and r.effect = 'freeze');
    perform app.void_strikes(c.id);
  else
    insert into app.notices (owner_id, kind, rule, target_kind, target_id)
      select a.owner_id, 'appeal_refused', case when c.sealed then 'safety_review' else r.rule end, r.target_kind, r.target_id from app.restrictions r where r.id = a.restriction_id;
  end if;
  update app.cases set state = 'closed', version = version + 1 where id = c.id and state = 'appealed';
  perform app.log_act('appeal.decide', c.id, a.id, p_outcome);
  return true;
end $$;
create or replace function app.void_strikes(p_case uuid) returns void language plpgsql set search_path = '' as $$
begin
  update app.strike_cases set voided_at = now() where case_id = p_case and voided_at is null;
  update app.strikes s set voided_at = now() where s.voided_at is null and s.id in (select x.strike_id from app.strike_cases x where x.case_id = p_case)
    and not exists (select from app.strike_cases x where x.strike_id = s.id and x.voided_at is null);
end $$;
create function app.report_state(p_receipt text) returns table (state text, result text, "dueAt" timestamptz) language sql stable security definer set search_path = '' as $$
  select case c.state when 'open' then 'received' when 'acknowledged' then 'in_review' else 'decided' end,
      case c.decision when 'remove' then 'removed' when 'label_ai' then 'labelled' when 'answered' then 'answered' when 'no_breach' then 'kept' end, c.due_at
    from app.reports r join app.cases c on c.id = r.case_id where r.receipt = p_receipt $$;
revoke all on function app.appeal_list(), app.appeal_decide(uuid, text), app.report_state(text) from public;
grant execute on function app.appeal_list(), app.appeal_decide(uuid, text), app.report_state(text) to app_user;
