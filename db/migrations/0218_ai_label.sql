-- VD-713, VD-714.07 · Who puts the AI label on and who takes it off, what a file says about itself, and what an owner can answer.

-- maker: the tool that a marked file names. A label by staff or by a file has a case, so an appeal has something to stand on.
alter table app.cases add column maker text check (char_length(maker) between 1 and 60);
-- A person took the label off then: what the files of before say about themselves counts no more.
alter table app.dramas add column ai_judged_at timestamptz;
alter table app.notices add column case_id uuid references app.cases (id), add column maker text check (char_length(maker) between 1 and 60);
create index notices_case_idx on app.notices (case_id);
-- An appeal against a label has no restriction, and what a machine did has no first person.
alter table app.appeals alter column restriction_id drop not null, alter column first_by drop not null;
create unique index appeals_label_idx on app.appeals (case_id) where restriction_id is null;
grant select (case_id) on app.appeals to app_user;

-- The drama of a case, a report or a notice; null for a channel, an account and a comment.
create function app.drama_of(p_kind text, p_id uuid) returns uuid language sql stable set search_path = '' as $$
  select case p_kind when 'drama' then p_id when 'episode' then (select e.drama_id from app.episodes e where e.id = p_id) end $$;
create function app.file_says_ai(d app.dramas) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from app.media_assets m where m.drama_id = d.id and m.ai_marks @> '{"ai": "yes"}'
    and m.created_at > coalesce(d.ai_judged_at, '-infinity')) $$;

create function app.label_case(p_drama uuid, p_media uuid, p_maker text) returns uuid language sql set search_path = '' as $$
  insert into app.cases (target_kind, target_id, media_id, seen, category, clock_version, rank, sealed, reports, state, acknowledge_by, due_at,
      acknowledged_at, decided_at, decided_by, decision, in_time, maker)
    select 'drama', p_drama, p_media, app.words_of('drama', p_drama), k.category, k.version, k.rank, k.sealed, 0, 'decided', now(), now(),
      now(), now(), app.me(), 'label_ai', true, p_maker from app.clock('unlabelled_ai') k returning id $$;
-- Every change of the label by staff or by a file goes through here, so its creator always hears of it.
create function app.set_label(p_drama uuid, p_ai boolean, p_case uuid) returns void language sql set search_path = '' as $$
  with d as (update app.dramas set ai_made = p_ai, ai_locked = p_ai and app.me() is not null,
      ai_judged_at = case when p_ai then ai_judged_at else now() end where id = p_drama returning id, owner_id)
  insert into app.notices (owner_id, kind, rule, target_kind, target_id, case_id, detail, maker)
    select d.owner_id, case when p_ai then 'labelled' else 'label_removed' end, 'unlabelled_ai', 'drama', d.id, c.id,
        case when p_ai and c.decided_by is null then 'file' end, c.maker from d left join app.cases c on c.id = p_case $$;

-- A file that says so labels its drama once.
create or replace function app.mark_ai() returns trigger language plpgsql security definer set search_path = '' as $$
declare d app.dramas;
begin
  select * into d from app.dramas where id = new.drama_id for update;
  if d.ai_made is distinct from true and app.file_says_ai(d) then
    perform app.set_label(d.id, true, app.label_case(d.id, new.id, new.ai_marks ->> 'maker')); end if;
  return null;
end $$;
-- Its creator is told why the switch is closed. This comes before the rule of a released drama (0020), which names no source.
drop trigger keep_ai_label on app.dramas;
drop function app.keep_ai_label();
create function app.guard_ai_mark() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.ai_made is distinct from true and app.file_says_ai(new) then
    raise exception 'the file itself says that AI made it' using errcode = 'TS13A', detail = '{"path": "ai_made", "code": "file_mark"}'; end if;
  return new;
end $$;
create trigger guard_ai_mark before update of ai_made on app.dramas for each row execute function app.guard_ai_mark();

create or replace function app.staff_label(p_drama uuid, p_ai boolean, p_reason text) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := app.owner_of('drama', p_drama); v_case uuid;
begin
  if not app.has_role('reviewer', 'senior') or v_owner = app.me() then raise exception 'not allowed' using errcode = 'TS003'; end if;
  if v_owner is null then raise exception 'no such drama' using errcode = 'TS001'; end if;
  if p_ai then                                                             -- the case that ended with this label a moment ago, or one of its own
    select c.id into v_case from app.cases c where c.decided_by = app.me() and c.decided_at = now() and c.decision = 'label_ai'
      and app.drama_of(c.target_kind, c.target_id) = p_drama;
    v_case := coalesce(v_case, app.label_case(p_drama, null, null));
  end if;
  perform app.set_label(p_drama, p_ai, v_case);
  perform app.log_act('drama.label', v_case, p_drama, p_reason);
  return true;
end $$;

-- What an owner can answer, once and within a year: a removal, the label that stands, and a hold by a machine until a person
-- has looked.
create function app.may_appeal(n app.notices) returns boolean language sql stable security definer set search_path = '' as $$
  select n.owner_id = app.me() and n.created_at > now() - interval '365 days' and case
    when n.kind = 'labelled' then n.case_id is not null
      and exists (select from app.dramas d where d.id = n.target_id and d.ai_made)
      and not exists (select from app.notices x where x.owner_id = n.owner_id and x.target_id = n.target_id and x.kind = 'labelled' and x.created_at > n.created_at)
      and not exists (select from app.appeals a where a.case_id = n.case_id and a.restriction_id is null)
    when n.kind in ('held', 'removed', 'channel_ended') then exists (select from app.restrictions r where r.id = n.restriction_id
      and (r.by_id is null) = (n.kind = 'held') and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)
      and not exists (select from app.appeals a where a.restriction_id = r.id))
    else false end $$;
create or replace function app.appeal(p_notice uuid, p_text text) returns uuid language plpgsql security definer set search_path = '' as $$
declare n app.notices; r app.restrictions; c app.cases; v_id uuid;
begin
  select * into n from app.notices where id = p_notice and owner_id = app.me();
  if n.id is null then raise exception 'no such notice' using errcode = 'TS001'; end if;
  select * into r from app.restrictions where id = n.restriction_id;
  select * into c from app.cases where id = coalesce(r.case_id, n.case_id) for update;             -- two phones at once, and a decision at the same moment
  if not app.may_appeal(n) then raise exception 'no appeal is open for this' using errcode = 'TS004'; end if;
  insert into app.appeals (restriction_id, case_id, owner_id, first_by, text, due_at)
    values (r.id, c.id, n.owner_id, case when r.id is null then c.decided_by else r.by_id end, p_text,
      case when n.kind = 'held' then c.due_at else now() + interval '7 days' end) returning id into v_id;
  update app.cases set state = 'appealed', due_at = now() + interval '7 days', version = version + 1 where id = c.id and state = 'decided';
  return v_id;
end $$;
-- The answer to a hold is no appeal: whoever decides that case reads it there.
create or replace function app.appeal_list() returns table (id uuid, "caseId" uuid, kind text, "targetId" uuid, category text, "createdAt" timestamptz, "dueAt" timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, a.case_id, coalesce(r.target_kind, c.target_kind), coalesce(r.target_id, c.target_id), c.category, a.created_at, a.due_at
    from app.appeals a join app.cases c on c.id = a.case_id left join app.restrictions r on r.id = a.restriction_id
   where a.outcome is null and (r.id is null or r.by_id is not null) and (app.me() in (a.first_by, a.owner_id)) is not true
     and case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end
   order by a.due_at, a.id limit 100 $$;
create or replace function app.appeal_decide(p_appeal uuid, p_outcome text) returns boolean language plpgsql security definer set search_path = '' as $$
declare a app.appeals; c app.cases; r app.restrictions;
begin
  select * into c from app.cases where id = (select x.case_id from app.appeals x where x.id = p_appeal) for update;  -- the case first, as every decision does
  select * into a from app.appeals where id = p_appeal for update;
  select * into r from app.restrictions where id = a.restriction_id;
  if c.id is null or not (case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end) then
    raise exception 'no such appeal' using errcode = 'TS001'; end if;
  if app.me() in (a.first_by, a.owner_id) or exists (select from app.reports x where x.case_id = c.id and x.reporter_id = app.me()) then
    raise exception 'another person decides this' using errcode = 'TS003'; end if;
  if a.outcome is not null or (r.id is not null and r.by_id is null) then raise exception 'already decided, or decided with its case' using errcode = 'TS004'; end if;
  update app.appeals set outcome = p_outcome, decided_by = app.me(), decided_at = now() where id = a.id;
  if p_outcome = 'upheld' then
    insert into app.notices (owner_id, kind, rule, target_kind, target_id) values (a.owner_id, 'appeal_refused',
      case when c.sealed then 'safety_review' else coalesce(r.rule, c.category) end, coalesce(r.target_kind, c.target_kind), coalesce(r.target_id, c.target_id));
  elsif r.id is null then perform app.set_label(app.drama_of(c.target_kind, c.target_id), false, c.id);
  else
    perform app.lift(x.id, 'APPEAL') from app.restrictions x where x.id = r.id or (x.case_id = c.id and x.effect = 'freeze');
    perform app.void_strikes(c.id);
  end if;
  update app.cases set state = 'closed', version = version + 1 where id = c.id and state = 'appealed';
  perform app.log_act('appeal.decide', c.id, a.id, p_outcome);
  return true;
end $$;
-- A person has looked at what a machine held: that settles what its owner wrote.
create function app.settle_answer() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update app.appeals a set outcome = case new.why when 'REPLACED' then 'upheld' else 'overturned' end, decided_by = new.by_id, decided_at = now()
    from app.restrictions r where r.id = new.restriction_id and r.by_id is null and a.restriction_id = r.id and a.outcome is null;
  return null;
end $$;
create trigger settle_answer after insert on app.restriction_lifts for each row when (new.by_id is not null) execute function app.settle_answer();

-- A real person shown or heard through AI has agreed, or nothing goes out. The worker's release round passes over it (0037).
create function app.guard_person() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select from app.drama_rights r where r.drama_id = case tg_table_name when 'dramas' then new.id else (to_jsonb(new) ->> 'drama_id')::uuid end
      and r.real_person and not r.person_consent) then
    raise exception 'the person shown has to agree' using errcode = 'TS13B', detail = '{"path": "personConsent", "code": "missing"}'; end if;
  return new;
end $$;
create trigger guard_person before update of state on app.dramas for each row
  when (session_user = 'app_user' and old.state <> new.state and new.state in ('scheduled', 'published')) execute function app.guard_person();
create trigger guard_person before update of state on app.episodes for each row
  when (session_user = 'app_user' and old.state <> new.state and new.state in ('scheduled', 'published')) execute function app.guard_person();
-- What the creator stated about a real person, for whoever may read that case.
create function app.case_statement(p_case uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('realPerson', r.real_person, 'personConsent', r.person_consent, 'declaredAt', r.declared_at)
    from app.cases c join app.drama_rights r on r.drama_id = app.drama_of(c.target_kind, c.target_id)
   where c.id = p_case and case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end $$;

revoke all on function app.label_case(uuid, uuid, text), app.set_label(uuid, boolean, uuid), app.settle_answer(), app.guard_person(), app.mark_ai(),
  app.file_says_ai(app.dramas), app.may_appeal(app.notices), app.case_statement(uuid) from public;
grant execute on function app.file_says_ai(app.dramas), app.may_appeal(app.notices), app.case_statement(uuid) to app_user;
