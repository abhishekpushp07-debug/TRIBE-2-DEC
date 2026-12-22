-- VD-707 · One appeal against every decision, for a person who had no part in it; one second look at a report that was turned
-- down; and the duty list, so that such a person is always there.

-- One line of a long function changes in place, so its newest body stays, whoever wrote it. A line that is not there stops this.
create or replace function pg_temp.mend(p_function text, p_old text, p_new text) returns void language plpgsql as $$
declare v text := pg_get_functiondef(p_function::regprocedure);
begin
  if position(p_old in v) = 0 then raise exception '% has no such line: %', p_function, p_old; end if;
  execute replace(v, p_old, p_new);
end $$;

-- What an appeal needs to know: the strike a notice tells of, and what an age rating stood on before. The place in the video that
-- the writer of a notice names stays, so the end of an appeal names the place of what it was about.
alter table app.notices
  add column strike_id uuid references app.strikes (id),
  add column was       jsonb;
create index notices_strike_idx on app.notices (strike_id);
do $$ declare v_kinds text := (select pg_get_constraintdef(oid) from pg_constraint where conname = 'notices_kind_check'); begin
  alter table app.notices drop constraint notices_kind_check;
  execute 'alter table app.notices add constraint notices_kind_check '
    || replace(v_kinds, 'ARRAY[', 'ARRAY[''strike_lifted''::text, ''rating_lifted''::text, ''appeal_rated''::text, ''release_held''::text, ');
end $$;
select pg_temp.mend('app.tell_owner()', 'new.at_second := coalesce(', 'new.at_second := coalesce(new.at_second, ');
select pg_temp.mend('app.tell_owner()', 'coalesce(v_seen, case', 'coalesce(v_seen, new.episode_id, case');
select pg_temp.mend('app.give_strike(app.cases)', 'target_id, until)', 'target_id, until, strike_id)');
select pg_temp.mend('app.give_strike(app.cases)', 's.paused_until from app.strikes s where s.id = v_id', 's.paused_until, s.id from app.strikes s where s.id = v_id');
select pg_temp.mend('app.staff_rate(uuid, text, text[])', $q$target_id, detail) values (v.owner_id, 'rated', 'age_rating', 'drama', p_drama, p_rating)$q$,
  $q$target_id, detail, was) values (v.owner_id, 'rated', 'age_rating', 'drama', p_drama, p_rating,
    jsonb_build_object('rating', v.rating, 'descriptors', v.descriptors, 'floor', v.rating_floor))$q$);

-- An appeal is about a notice, or about a report that was turned down. first_by decided, also_by asked for that second yes:
-- neither ever takes or decides it, and the table is what says so. taken_by: 15 minutes, then it is back in the list.
alter table app.appeals
  alter column restriction_id drop not null, alter column case_id drop not null, alter column owner_id drop not null,
  alter column first_by drop not null, alter column text drop not null,
  add column notice_id   uuid unique references app.notices (id) on delete set null,
  add column report_id   uuid unique references app.reports (id),
  add column also_by     uuid references app.accounts (id),
  add column taken_by    uuid references app.accounts (id),
  add column taken_until timestamptz,
  add column rang_at     timestamptz,                                      -- when its last days woke somebody
  drop constraint appeals_check, drop constraint appeals_check1, drop constraint appeals_outcome_check,
  add constraint appeals_outcome_check check (outcome in ('upheld', 'overturned', 'rated')),
  add constraint appeals_end_check check ((outcome is null) = (decided_at is null)),
  add constraint appeals_other_person_check check (first_by not in (decided_by, taken_by) and also_by not in (decided_by, taken_by)
    and owner_id not in (decided_by, taken_by));
drop index app.appeals_open_idx;
create index appeals_open_idx on app.appeals (due_at, id) where outcome is null;
create index appeals_also_idx on app.appeals (also_by);
create index appeals_taken_idx on app.appeals (taken_by);
grant select (notice_id) on app.appeals to app_user;
create policy appeals_ring on app.appeals for update to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant update (rang_at) on app.appeals to app_worker;

-- A strike for six months, all else for a year, to the end of that day in India. Null: nothing was decided against anybody.
create or replace function app.appeal_until(p_kind text, p_at timestamptz) returns timestamptz language sql stable set search_path = '' as $$
  select ((p_at at time zone 'Asia/Kolkata')::date + case when p_kind in ('warning', 'strike') then interval '6 months'
      when p_kind in ('held', 'removed', 'frozen', 'channel_ended', 'labelled', 'rated') then interval '1 year' end + interval '1 day') at time zone 'Asia/Kolkata' - interval '1 microsecond' $$;
-- Whether what a notice tells of still stands: not lifted, not voided, not followed by another label or rating.
create function app.stands(n app.notices) returns boolean language sql stable set search_path = '' as $$
  select case when n.strike_id is not null then exists (select from app.strikes s where s.id = n.strike_id and s.voided_at is null)
    when n.kind = 'labelled' then exists (select from app.dramas d where d.id = n.target_id and d.ai_locked)
    when n.kind = 'rated' then n.was is not null and exists (select from app.dramas d where d.id = n.target_id and d.rating_floor = n.detail)
    else n.restriction_id is not null and not exists (select from app.restriction_lifts l where l.restriction_id = n.restriction_id) end $$;
create or replace function app.appeal_state(n app.notices) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce(a.outcome, 'open') from app.appeals a where a.notice_id = n.id),
    case when app.appeal_until(n.kind, n.created_at) >= now() and app.stands(n) then 'possible' end) where n.owner_id = app.me() $$;
-- Where no line is open to an appeal, the refusal of the one that was asked for says why.
select pg_temp.mend('app.appeal_lines(uuid, text, uuid)', $q$if lines = 0 then raise exception 'no appeal is open for this' using errcode = 'TS004'; end if;$q$,
  'if lines = 0 then id := app.appeal(coalesce(p_line, p_notice), p_text); lines := 1; end if;');

create or replace function app.appeal(p_notice uuid, p_text text) returns uuid language plpgsql security definer set search_path = '' as $$
declare n app.notices; r app.restrictions; c app.cases; v_last timestamptz; v_id uuid;
begin
  select * into n from app.notices where id = p_notice and owner_id = app.me() for update;              -- two phones at once
  if n.id is null then raise exception 'no such notice' using errcode = 'TS001'; end if;
  select * into r from app.restrictions where id = n.restriction_id;
  select * into c from app.cases where id = coalesce(r.case_id,
    (select x.case_id from app.strike_cases x where x.strike_id = n.strike_id and x.voided_at is null limit 1)) for update;
  v_last := app.appeal_until(n.kind, n.created_at);
  if v_last is null or not app.stands(n) or exists (select from app.appeals a where a.notice_id = n.id) then raise exception 'no appeal is open for this' using errcode = 'TS004'; end if;
  if v_last < now() then raise exception 'too late' using errcode = 'TS004',
    detail = jsonb_build_object('path', 'notice', 'code', 'too_late', 'last', (v_last at time zone 'Asia/Kolkata')::date); end if;
  insert into app.appeals (notice_id, restriction_id, case_id, owner_id, first_by, also_by, text, due_at)
    values (n.id, r.id, c.id, n.owner_id, coalesce(r.by_id, (select s.by_id from app.strikes s where s.id = n.strike_id), (select l.staff_id from app.staff_log l   -- of a label and a rating
      where l.subject = n.target_id and l.at = n.created_at and l.act in ('drama.label', 'drama.rate') limit 1)), c.second_by, p_text, now() + interval '7 days') returning id into v_id;
  update app.cases set state = 'appealed', due_at = now() + interval '7 days', version = version + 1 where id = c.id and state in ('decided', 'appealed');
  return v_id;
end $$;

-- What a viewer may ask about a report that was turned down, once for all who sent one about the same case. Only the API's two
-- routes call this: one has checked the code of the ticket, the other whose report it is.
drop function app.report_state(text);
create function app.report_state(p_receipt text) returns table (state text, result text, "dueAt" timestamptz, "secondLook" text)
language sql stable security definer set search_path = '' as $$
  select case c.state when 'open' then 'received' when 'acknowledged' then 'in_review' else 'decided' end,
      case c.decision when 'remove' then 'removed' when 'label_ai' then 'labelled' when 'answered' then 'answered' when 'no_breach' then 'kept' end,
      case when a.id is not null and a.outcome is null then a.due_at else c.due_at end,
      case when a.id is not null then coalesce(a.outcome, 'open') when c.decision = 'no_breach' and c.decided_at > now() - interval '180 days' then 'possible' end
    from app.reports r join app.cases c on c.id = r.case_id
      left join lateral (select x.* from app.reports y join app.appeals x on x.report_id = y.id where y.case_id = r.case_id order by x.created_at desc limit 1) a on true
   where r.receipt = p_receipt $$;
create function app.second_look(p_receipt text) returns table (state text, result text, "dueAt" timestamptz, "secondLook" text)
language plpgsql security definer set search_path = '' as $$
declare r app.reports; c app.cases;
begin
  select * into r from app.reports x where x.receipt = p_receipt;
  if r.id is null then raise exception 'no such report' using errcode = 'TS001'; end if;
  select * into c from app.cases x where x.id = r.case_id for update;                                   -- two of its senders at once
  if (select s."secondLook" from app.report_state(p_receipt) s) is distinct from 'possible' then raise exception 'no second look is open for this' using errcode = 'TS004'; end if;
  insert into app.appeals (report_id, case_id, owner_id, first_by, also_by, due_at) values (r.id, c.id, r.reporter_id, c.decided_by, c.second_by, now() + interval '7 days');
  return query select * from app.report_state(p_receipt);
end $$;

-- The appeal behind its case, both locked, for somebody who may act on it. Nothing comes back to a person who had a part in the
-- decision: their try is written here, because an error would take the line back with everything else.
create function app.appeal_for(p_appeal uuid, p_act text) returns app.appeals language plpgsql set search_path = '' as $$
declare a app.appeals; c app.cases;
begin
  select * into c from app.cases where id = (select x.case_id from app.appeals x where x.id = p_appeal) for update;
  select * into a from app.appeals where id = p_appeal for update;
  if a.id is null or not (case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end) then
    raise exception 'no such appeal' using errcode = 'TS001'; end if;
  if app.me() in (a.first_by, a.also_by) then
    insert into app.staff_log (staff_id, act, case_id, subject, reason, refused) values (app.me(), 'appeal.' || p_act, c.id, a.id, 'SAME_REVIEWER', true);
    return null;
  end if;
  if app.me() = a.owner_id or exists (select from app.reports r where r.case_id = c.id and r.reporter_id = app.me()) then
    raise exception 'nobody judges their own thing' using errcode = 'TS003'; end if;
  if p_act <> 'open' and (a.outcome is not null or (a.taken_until > now() and a.taken_by <> app.me())) then
    raise exception 'decided, or in the hands of somebody else' using errcode = 'TS004'; end if;
  return a;
end $$;
create function app.appeal_row(a app.appeals) returns table (id uuid, about text, "caseId" uuid, kind text, "targetId" uuid, category text, "createdAt" timestamptz, "dueAt" timestamptz, "takenUntil" timestamptz)
language sql stable set search_path = '' as $$
  select a.id, coalesce(n.kind, 'report'), a.case_id, coalesce(n.target_kind, r.target_kind), coalesce(n.target_id, r.target_id), coalesce(c.category, n.rule), a.created_at, a.due_at, a.taken_until
    from (select) one left join app.notices n on n.id = a.notice_id left join app.reports r on r.id = a.report_id left join app.cases c on c.id = a.case_id $$;
-- With the words, so it is given only behind a line in the staff log.
create function app.appeal_card(a app.appeals) returns jsonb language sql stable set search_path = '' as $$
  select to_jsonb(x) || jsonb_build_object('text', a.text, 'rating', n.detail, 'ratingBefore', n.was ->> 'rating')
    from app.appeal_row(a) x left join app.notices n on n.id = a.notice_id $$;
create function app.appeal_open(p_appeal uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a app.appeals := app.appeal_for(p_appeal, 'open');
begin
  if a.id is null then return '{"refused": "SAME_REVIEWER"}'; end if;
  perform app.log_act('appeal.open', a.case_id, a.id, 'read');
  return app.appeal_card(a);
end $$;
-- Whether the caller may be given it: not their decision, their thing or their report, and of a kind their role reads.
create function app.appeal_free(a app.appeals, p_me uuid, p_sealed boolean[]) returns boolean language sql stable set search_path = '' as $$
  select p_me is distinct from a.first_by and p_me is distinct from a.also_by and p_me is distinct from a.owner_id
    and coalesce((select c.sealed from app.cases c where c.id = a.case_id), false) = any (p_sealed)
    and not exists (select from app.reports r where r.case_id = a.case_id and r.reporter_id = p_me) $$;
create function app.reads_sealed() returns boolean[] language sql stable set search_path = '' as $$
  select array_remove(array[case when app.has_role('reviewer', 'senior') then false end, case when app.has_role('child_safety') then true end], null) $$;
-- This one, or without an id the next one: 15 minutes for its taker alone. A locked row is being taken by somebody else.
create function app.appeal_take(p_appeal uuid default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a app.appeals; v_me uuid := app.me(); v_sealed boolean[] := app.reads_sealed();
begin
  if p_appeal is not null then
    a := app.appeal_for(p_appeal, 'take');
    if a.id is null then return '{"refused": "SAME_REVIEWER"}'; end if;
  else
    select * into a from app.appeals x where x.outcome is null and (x.taken_until is null or x.taken_until <= now()) and app.appeal_free(x, v_me, v_sealed)
      order by x.due_at, x.id limit 1 for update skip locked;
    if a.id is null then return null; end if;
  end if;
  update app.appeals set taken_by = v_me, taken_until = now() + interval '15 minutes' where id = a.id returning * into a;
  perform app.log_act('appeal.take', a.case_id, a.id, 'taken');
  return app.appeal_card(a);
end $$;
drop function app.appeal_list();
create function app.appeal_list() returns table (id uuid, about text, "caseId" uuid, kind text, "targetId" uuid, category text, "createdAt" timestamptz, "dueAt" timestamptz, "takenUntil" timestamptz)
language sql stable security definer set search_path = '' as $$
  select x.* from (select o.* from app.appeals o where o.outcome is null and app.appeal_free(o, (select app.me()), (select app.reads_sealed())) order by o.due_at, o.id limit 100) a
    cross join lateral app.appeal_row(a) x order by a.due_at, a.id $$;

-- A decision that no longer stands takes its strike with it, unless another fault of the same strike still does. The notice of
-- the same step says that it is gone too.
create or replace function app.void_strikes(p_case uuid) returns void language plpgsql set search_path = '' as $$
declare v_level text;
begin
  update app.strike_cases set voided_at = now() where case_id = p_case and voided_at is null;
  update app.strikes s set voided_at = now() where s.voided_at is null and s.id in (select x.strike_id from app.strike_cases x where x.case_id = p_case)
    and not exists (select from app.strike_cases x where x.strike_id = s.id and x.voided_at is null) returning s.level into v_level;
  update app.notices n set detail = v_level from app.restrictions r
    where v_level is not null and r.case_id = p_case and n.restriction_id = r.id and n.kind = 'lifted' and n.created_at = now();
end $$;
-- Hidden content comes back under a higher age rating, without its strike, and its creator cannot go below.
create function app.keep_rated(a app.appeals, n app.notices, p_rating text, p_descriptors text[]) returns void language plpgsql set search_path = '' as $$
begin
  update app.dramas d set rating = p_rating, descriptors = p_descriptors, rating_floor = p_rating
   where d.id = coalesce((select e.drama_id from app.episodes e where n.target_kind = 'episode' and e.id = n.target_id), n.target_id)
     and a.restriction_id is not null and n.rule <> 'safety_review' and app.rating_rank(p_rating) > app.rating_rank(d.rating);
  if not found then raise exception 'only a hidden drama is kept with a higher rating' using errcode = 'TS004'; end if;
  perform app.lift(a.restriction_id, 'REPLACED');                                                      -- one notice tells of it, not two
  perform app.void_strikes(a.case_id);
end $$;
-- What stood before comes back, but never below an episode that is out, nor over a rating the creator has chosen since.
create function app.unrate(n app.notices) returns text language plpgsql set search_path = '' as $$
declare v_most integer := (select max(app.rating_rank(e.rating)) from app.episodes e where e.drama_id = n.target_id and e.state = 'published'); v_rating text;
begin
  update app.dramas d set rating_floor = n.was ->> 'floor',
      rating = case when t.back then n.was ->> 'rating' else d.rating end,
      descriptors = case when t.back then array(select jsonb_array_elements_text(n.was -> 'descriptors')) else d.descriptors end
    from (select x.id, x.rating = n.detail and n.was ->> 'rating' is not null and app.rating_rank(n.was ->> 'rating') >= coalesce(v_most, 0) as back from app.dramas x where x.id = n.target_id) t
   where d.id = t.id and d.rating_floor = n.detail returning d.rating into v_rating;
  return v_rating;
end $$;
-- A won second look is a new case in the hands of the one who looked. The reports go with it, so their senders read its end.
create function app.look_again(a app.appeals) returns uuid language plpgsql set search_path = '' as $$
declare v_case uuid := (select app.join_case(r.target_kind, r.target_id, app.clock(r.category)) from app.reports r where r.id = a.report_id);
begin
  update app.cases set state = 'acknowledged', owner_id = app.me(), acknowledged_at = now(), version = version + 1 where id = v_case and state = 'open';
  update app.reports set case_id = v_case where case_id = a.case_id;
  return v_case;
end $$;
drop function app.appeal_decide(uuid, text);
-- upheld: nothing changes. overturned: exactly what it was about ends. rated: see above. The end of the appeal itself comes first.
create function app.appeal_decide(p_appeal uuid, p_outcome text, p_rating text default null, p_descriptors text[] default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a app.appeals := app.appeal_for(p_appeal, 'decide'); n app.notices; v_kind text; v_detail text := p_rating; v_case uuid;
begin
  if a.id is null then return '{"refused": "SAME_REVIEWER"}'; end if;
  select * into n from app.notices where id = a.notice_id;
  update app.appeals set outcome = p_outcome, decided_by = app.me(), decided_at = now() where id = a.id;
  case when p_outcome = 'upheld' then v_kind := 'appeal_refused';
    when p_outcome = 'rated' then perform app.keep_rated(a, n, p_rating, p_descriptors); v_kind := 'appeal_rated';
    when a.report_id is not null then v_case := app.look_again(a);
    when a.restriction_id is not null then
      perform app.lift(r.id, 'APPEAL') from app.restrictions r where r.id = a.restriction_id or (r.case_id = a.case_id and r.effect = 'freeze');
      perform app.void_strikes(a.case_id);
    when n.strike_id is not null then
      update app.strike_cases set voided_at = now() where strike_id = n.strike_id and voided_at is null;
      update app.strikes set voided_at = now() where id = n.strike_id and voided_at is null returning level, 'strike_lifted' into v_detail, v_kind;
    when n.kind = 'labelled' then
      update app.dramas set ai_made = false, ai_locked = false where id = n.target_id and ai_locked returning case when not ai_made then 'label_removed' end into v_kind;
    else v_detail := app.unrate(n); v_kind := case when v_detail is not null then 'rating_lifted' end;
  end case;
  if v_kind is null and a.restriction_id is null and a.report_id is null then raise exception 'it stands no longer, or the file itself says that AI made it' using errcode = 'TS004'; end if;
  if v_kind is not null and n.id is not null then
    insert into app.notices (owner_id, kind, rule, target_kind, target_id, episode_id, at_second, detail, until) values (n.owner_id, v_kind, n.rule, n.target_kind, n.target_id, n.episode_id, n.at_second, v_detail,
      case when p_outcome <> 'overturned' then now() + interval '30 days' end);                          -- the last day for the committee of the government
  end if;
  update app.cases c set state = 'closed', version = version + 1 where c.id = a.case_id and c.state = 'appealed' and not exists (select from app.appeals o where o.case_id = c.id and o.outcome is null);
  perform app.log_act('appeal.decide', a.case_id, a.id, p_outcome);
  return jsonb_build_object('outcome', p_outcome, 'caseId', v_case);
end $$;
-- The worker, once a minute: what an open appeal is about ended another way, so the appeal ends with it. A hold that became a
-- removal has a new notice, and that one its own appeal.
create function app.end_appeals(p_now timestamptz) returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  update app.appeals a set decided_at = p_now, outcome = case when exists (select from app.restriction_lifts l where l.restriction_id = a.restriction_id and l.why = 'REPLACED') then 'upheld' else 'overturned' end
   where a.id in (select x.id from app.appeals x join app.notices n on n.id = x.notice_id where x.outcome is null and not app.stands(n) for update of x skip locked);
  get diagnostics v_n = row_count;
  return v_n;
end $$;
-- What still hides a thing of the caller's, as the rule a notice names; creator: their own wish, which nothing else undoes.
create function app.still_held(p_kind text, p_id uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when r.source = 'deletion' then 'creator' when c.sealed or c.category = 'underage' then 'safety_review' else r.rule end
    from app.restrictions r left join app.cases c on c.id = r.case_id
   where r.owner_id = app.me() and r.effect <> 'freeze' and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)
     and ((r.target_kind, r.target_id) = (p_kind, p_id) or (p_kind in ('drama', 'episode', 'channel') and r.target_kind in ('channel', 'account'))
       or (p_kind = 'episode' and r.target_kind = 'drama' and r.target_id = (select e.drama_id from app.episodes e where e.id = p_id)))
   order by (r.source = 'deletion') desc, r.created_at desc limit 1 $$;

-- Who decided first does not read the words of the appeal in the case either; and those words go 180 days after its own end.
select pg_temp.mend('app.case_file(uuid)', $q$'text', a.text, 'outcome'$q$, $q$'text', case when app.me() in (a.first_by, a.also_by) is not true then a.text end, 'outcome'$q$);
select pg_temp.mend('app.forget_words(timestamptz)', $q$update app.appeals set text = '(erased)' where case_id = any (v_ids);$q$,
  $q$update app.appeals a set text = null from app.notices n where n.id = a.notice_id and a.text is not null and a.decided_at < p_now - interval '180 days'
    and not app.kept_by_law(a.owner_id, case n.target_kind when 'drama' then n.target_id end, case n.target_kind when 'episode' then n.target_id end);$q$);
create index appeals_words_idx on app.appeals (decided_at) where text is not null;

-- The duty list (VD-707.09): a month is saved whole or not at all. Each day has two different reviewers, because the second look
-- needs a second person, and somebody for the night.
create table app.duty_days (
  day   date primary key,
  one   uuid not null references app.staff_members (account_id),
  two   uuid not null references app.staff_members (account_id),
  night uuid not null references app.staff_members (account_id),
  check (one <> two)
);
create index duty_days_one_idx on app.duty_days (one);
create index duty_days_two_idx on app.duty_days (two);
create index duty_days_night_idx on app.duty_days (night);
alter table app.duty_days enable row level security; alter table app.duty_days force row level security;
create policy duty_days_program on app.duty_days for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
create policy duty_days_worker on app.duty_days for select to app_worker using ((select app.worker_id()) is not null);
create policy duty_days_staff on app.duty_days for select to app_user using ((select app.has_role('reviewer', 'senior', 'child_safety', 'admin')));
grant select on app.duty_days to app_user, app_worker;
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, why) values ('duty_days', 'one = $1 or two = $1 or night = $1', 'staff');
alter table app.data_map force row level security;

create function app.duty_save(p_month date, p_days jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare v_day date; v_code text; v_reviewers uuid[]; v_nights uuid[]; v_end date := p_month + interval '1 month';
begin
  if not app.has_role('admin') then raise exception 'admins only' using errcode = 'TS003'; end if;
  select array_agg(r.account_id) filter (where r.role <> 'child_safety'), array_agg(r.account_id) into v_reviewers, v_nights
    from app.staff_roles r where r.role in ('reviewer', 'senior', 'child_safety') and now() >= r.starts_at and now() < r.ends_at and r.ended_at is null;
  select coalesce(m.day, g.day), case when g.day is null then 'missing' when m.day is null then 'other_month' when g.night = any (v_nights) then 'two_reviewers' else 'night' end into v_day, v_code
    from (select d::date as day from generate_series(p_month, v_end - 1, interval '1 day') d) m full join jsonb_to_recordset(p_days) as g(day date, reviewers uuid[], night uuid) using (day)
   where m.day is null or g.day is null or (g.reviewers[1] = any (v_reviewers) and g.reviewers[2] = any (v_reviewers) and g.reviewers[1] <> g.reviewers[2] and g.night = any (v_nights)) is not true
   order by 1 limit 1;
  if v_day is not null then raise exception 'a day is short' using errcode = 'TS011', detail = jsonb_build_object('path', v_day, 'code', v_code); end if;
  delete from app.duty_days where day >= p_month and day < v_end;
  insert into app.duty_days (day, one, two, night) select g.day, g.reviewers[1], g.reviewers[2], g.night from jsonb_to_recordset(p_days) as g(day date, reviewers uuid[], night uuid);
  perform app.log_act('duty.save', null, app.me(), 'month_' || to_char(p_month, 'YYYY_MM'));
  return v_end - p_month;
end $$;

do $$ declare f text; begin
  foreach f in array array['app.still_held(text, uuid)', 'app.report_state(text)', 'app.second_look(text)', 'app.appeal_list()', 'app.appeal_open(uuid)', 'app.appeal_take(uuid)',
      'app.appeal_decide(uuid, text, text, text[])', 'app.duty_save(date, jsonb)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
end $$;
revoke all on function app.stands(app.notices), app.appeal_for(uuid, text), app.appeal_row(app.appeals), app.appeal_card(app.appeals), app.appeal_free(app.appeals, uuid, boolean[]),
  app.reads_sealed(), app.keep_rated(app.appeals, app.notices, text, text[]), app.unrate(app.notices), app.look_again(app.appeals), app.end_appeals(timestamptz) from public;
grant execute on function app.end_appeals(timestamptz) to app_worker;
