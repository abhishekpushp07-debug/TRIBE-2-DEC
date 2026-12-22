drop trigger guard_person on app.dramas;
drop trigger guard_person on app.episodes;
drop trigger settle_answer on app.restriction_lifts;
drop trigger guard_ai_mark on app.dramas;
drop function app.guard_person(), app.settle_answer(), app.guard_ai_mark(), app.case_statement(uuid);
create or replace function app.mark_ai() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  update app.dramas set ai_made = true, updated_at = now() where id = new.drama_id and ai_made is distinct from true;
  return null;
end $$;
grant execute on function app.mark_ai() to public;
create function app.keep_ai_label() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.ai_made is distinct from true
     and exists (select from app.media_assets m where m.drama_id = new.id and m.ai_marks @> '{"ai": "yes"}') then
    new.ai_made := true;
  end if;
  return new;
end $$;
create trigger keep_ai_label before update of ai_made on app.dramas for each row execute function app.keep_ai_label();
create or replace function app.staff_label(p_drama uuid, p_ai boolean, p_reason text) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := app.owner_of('drama', p_drama);
begin
  if not app.has_role('reviewer', 'senior') or v_owner = app.me() then raise exception 'not allowed' using errcode = 'TS003'; end if;
  if v_owner is null then raise exception 'no such drama' using errcode = 'TS001'; end if;
  update app.dramas set ai_made = p_ai, ai_locked = p_ai where id = p_drama;
  insert into app.notices (owner_id, kind, rule, target_kind, target_id) values (v_owner, case when p_ai then 'labelled' else 'label_removed' end, 'unlabelled_ai', 'drama', p_drama);
  perform app.log_act('drama.label', null, p_drama, p_reason);
  return true;
end $$;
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
create or replace function app.appeal_list() returns table (id uuid, "caseId" uuid, kind text, "targetId" uuid, category text, "createdAt" timestamptz, "dueAt" timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, a.case_id, r.target_kind, r.target_id, c.category, a.created_at, a.due_at
    from app.appeals a join app.restrictions r on r.id = a.restriction_id join app.cases c on c.id = a.case_id
   where a.outcome is null and app.me() not in (a.first_by, a.owner_id) and case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end
   order by a.due_at, a.id limit 100 $$;
create or replace function app.appeal_decide(p_appeal uuid, p_outcome text) returns boolean language plpgsql security definer set search_path = '' as $$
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
drop function app.may_appeal(app.notices), app.set_label(uuid, boolean, uuid), app.label_case(uuid, uuid, text), app.file_says_ai(app.dramas), app.drama_of(text, uuid);
-- The older table knows no appeal without a removal by a person.
alter table app.appeals no force row level security;
delete from app.appeals where restriction_id is null or first_by is null;
alter table app.appeals force row level security;
drop index app.appeals_label_idx;
revoke select (case_id) on app.appeals from app_user;
alter table app.appeals alter column restriction_id set not null, alter column first_by set not null;
alter table app.notices drop column case_id, drop column maker;
alter table app.dramas drop column ai_judged_at;
alter table app.cases drop column maker;
