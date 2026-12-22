-- VD-709 · Both sides of a claim: whether its sender can be reached, what each side is told and when, which move is open from
-- which state, and an order of a court that stands whatever becomes of the claim beside it.
alter table app.claims add column reached boolean not null default false;     -- an account, or a phone that gave its code back; the clock runs either way
alter table app.notices alter column owner_id drop not null,                  -- a claimant without an account reads his by number and code
  add column claim_target_id uuid references app.claim_targets (id),
  add constraint notices_reader_check check (owner_id is not null or claim_target_id is not null);
create index notices_claim_idx on app.notices (claim_target_id);
-- Adds words to a list, whatever another lane has added to it before.
do $$ declare w record; v text; begin
  for w in select * from (values
      ('app.notices', 'notices_kind_check', 'kind', array['claimed', 'claim_over', 'claim_order', 'your_claim_removed', 'your_claim_rejected', 'your_claim_answered', 'your_claim_returned', 'your_claim_order']),
      ('app.otp_challenges', 'otp_challenges_purpose_check', 'purpose', array['claim'])) t (tab, con, col, more) loop
    select pg_get_expr(conbin, conrelid) into v from pg_constraint where conrelid = w.tab::regclass and conname = w.con;
    execute format('alter table %s drop constraint %I, add constraint %I check (%s or %I = any (%L::text[]))', w.tab, w.con, w.con, v, w.col, w.more);
  end loop;
end $$;

-- p also holds: reached, and the marks of the mail under older keys. A claim never slips into a decision: it makes the reviewer's
-- view of an open case stale, and when that case is decided in this very moment it gets a case of its own.
create or replace function app.file_claim(p jsonb, p_claimant bytea, p_claimant_key bytea, p_keys jsonb, out outcome text, out receipt text, out due timestamptz, out wait integer)
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := app.me(); v_old app.claims; v_id uuid; v_case uuid; v_kind text := p ->> 'kind'; v_clock app.clocks := app.clock('copyright'); v_target uuid;
  v_ids uuid[] := array(select distinct t::uuid from jsonb_array_elements_text(p -> 'ids') t order by 1);
  v_marks bytea[] := p_claimant_key || array(select decode(m, 'hex') from jsonb_array_elements_text(p -> 'marks') m);
begin
  perform pg_advisory_xact_lock(hashtextextended(concat('claim:', v_me, ':', p ->> 'key'), 0));
  select * into v_old from app.claims c where c.submission_key = p ->> 'key' and c.reporter_id is not distinct from v_me;
  if v_old.id is not null then
    receipt := v_old.receipt; outcome := case when v_old.body_hash = p ->> 'hash' then 'replayed' else 'conflict' end;
    due := v_old.created_at + v_clock.decide_in; return;
  end if;
  foreach v_target in array v_ids loop
    if not app.reportable(v_kind, v_target) then outcome := 'unknown'; return; end if;
  end loop;
  wait := app.velocity('claim', p_keys);
  if wait > 0 then outcome := 'limited'; return; end if;
  insert into app.claims (receipt, submission_key, body_hash, reporter_id, claimant, claimant_key, work, proof, reached, hard)
    values (p ->> 'receipt', p ->> 'key', p ->> 'hash', v_me, p_claimant, p_claimant_key, p ->> 'work', p ->> 'proof', v_me is not null or coalesce((p ->> 'reached')::boolean, false),
      3 <= (select count(distinct t.claim_id) from app.claim_targets t join app.claims c on c.id = t.claim_id
        where (c.claimant_key = any (v_marks) or c.reporter_id = v_me) and t.state = 'rejected' and t.ended_at > now() - interval '90 days')) returning id into v_id;
  foreach v_target in array v_ids loop
    loop
      v_case := app.join_case(v_kind, v_target, v_clock);
      update app.cases c set version = c.version + (c.opened_at < now())::integer where c.id = v_case and c.state in ('open', 'acknowledged');
      exit when found;
    end loop;
    insert into app.claim_targets (claim_id, target_kind, target_id, case_id) values (v_id, v_kind, v_target, v_case);
  end loop;
  outcome := 'filed'; receipt := p ->> 'receipt'; due := now() + v_clock.decide_in;
end $$;

-- The six moves of a claim. Nothing else is one, whoever asks.
create function app.guard_claim() returns trigger language plpgsql set search_path = '' as $$
begin
  if (old.state, new.state) in (('open', 'removed'), ('open', 'rejected'), ('open', 'withdrawn'), ('removed', 'rejected'), ('removed', 'withdrawn'), ('removed', 'returned')) then return new; end if;
  raise exception 'a claim does not go from % to %', old.state, new.state using errcode = 'TS004';
end $$;
create trigger guard_claim before update of state on app.claim_targets for each row when (old.state <> new.state) execute function app.guard_claim();
-- An appeal or a senior ended the removal: the claim did not stand.
create function app.claim_lifted() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update app.claim_targets set state = 'rejected', ended_at = now() where restriction_id = new.restriction_id and state = 'removed';
  return null;
end $$;
create trigger claim_lifted after insert on app.restriction_lifts for each row execute function app.claim_lifted();

-- What each side is told, in the step that made it so. The creator's removal and its end are written with the restriction (0036).
-- The kinds that begin with your_claim are the claimant's.
create function app.tell_claim(t app.claim_targets, p_kind text) returns void language sql set search_path = '' as $$
  insert into app.notices (owner_id, kind, rule, target_kind, target_id, claim_target_id)
    select case when p_kind like 'your\_claim%' then c.reporter_id else app.owner_of(t.target_kind, t.target_id) end, p_kind, 'copyright', t.target_kind, t.target_id, t.id
      from app.claims c where c.id = t.claim_id $$;
-- One line for a claim on many episodes of one drama: a stranger does not fill the creator's page.
create function app.claim_filed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select from app.claim_targets x join app.notices n on n.claim_target_id = x.id where x.claim_id = new.claim_id and n.kind = 'claimed'
      and app.drama_of(x.target_kind, x.target_id) = app.drama_of(new.target_kind, new.target_id)) then perform app.tell_claim(new, 'claimed'); end if;
  return null;
end $$;
create trigger claim_filed after insert on app.claim_targets for each row execute function app.claim_filed();
create function app.claim_moved() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.state <> old.state then
    if old.state = 'open' and new.state <> 'removed' then perform app.tell_claim(new, 'claim_over'); end if;
    if new.state <> 'withdrawn' then perform app.tell_claim(new, 'your_claim_' || new.state); end if;
  end if;
  if old.countered_at is null and new.countered_at is not null then perform app.tell_claim(new, 'your_claim_answered'); end if;
  if old.court_at is null and new.court_at is not null then perform app.tell_claim(new, 'claim_order'); perform app.tell_claim(new, 'your_claim_order'); end if;
  return null;
end $$;
create trigger claim_moved after update of state, countered_at, court_at on app.claim_targets for each row execute function app.claim_moved();

create function app.drama_of(p_kind text, p_id uuid) returns uuid language sql stable set search_path = '' as $$
  select case p_kind when 'episode' then (select e.drama_id from app.episodes e where e.id = p_id) else p_id end $$;
-- What a notice about a claim states beside its words: nothing of the other side but the number both of them hold.
create function app.claim_facts(n app.notices) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('number', c.receipt, 'dueAt', c.created_at + (app.clock('copyright')).decide_in, 'returnAt', t.return_at, 'courtAt', t.court_at,
      'episodes', array(select e.number from app.claim_targets x join app.episodes e on e.id = x.target_id where x.target_kind = 'episode'
        and (x.id = t.id or n.kind = 'claimed' and x.claim_id = t.claim_id and e.drama_id = app.drama_of(t.target_kind, t.target_id)) order by e.number))
    from app.claim_targets t join app.claims c on c.id = t.claim_id
   where t.id = n.claim_target_id or n.claim_target_id is null and t.restriction_id = n.restriction_id $$;
create function app.notice_claim(p_notice uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select app.claim_facts(n) from app.notices n where n.id = p_notice and n.owner_id = app.me() $$;
-- What the holder of the number and the code may read, never a name, a mail or an address.
drop function app.claim_state(text);
create function app.claim_state(p_receipt text, out work text, out "createdAt" timestamptz, out reached boolean, out targets jsonb, out notices jsonb) returns setof record
language sql stable security definer set search_path = '' as $$
  select c.work, c.created_at, c.reached, (select jsonb_agg(jsonb_build_object('kind', t.target_kind, 'id', t.target_id,
      'state', t.state, 'dueAt', k.due_at, 'returnAt', t.return_at, 'courtOrder', t.court_at is not null, 'counter', t.counter_words, 'counteredAt', t.countered_at) order by t.id)
    from app.claim_targets t join app.cases k on k.id = t.case_id where t.claim_id = c.id),
    (select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'targetKind', n.target_kind, 'targetId', n.target_id, 'createdAt', n.created_at, 'claim', app.claim_facts(n)) order by n.id desc), '[]')
      from app.claim_targets t join app.notices n on n.claim_target_id = t.id where t.claim_id = c.id and n.kind like 'your\_claim%')
  from app.claims c where c.receipt = p_receipt $$;
-- For the staff who may read the case, beside its file (0035): whether a claimant can be reached, how often he was wrong, ever and in
-- the 90 days that count, and the creator's whole answer, sealed for the notice it was given to.
create function app.case_claims(p_case uuid) returns table (receipt text, reached boolean, filed integer, rejected integer, recent integer, answer text, notice uuid)
language sql stable security definer set search_path = '' as $$
  select c.receipt, c.reached, p.filed, p.rejected, p.recent, encode(t.counter, 'base64'), (select n.id from app.notices n where n.restriction_id = t.restriction_id and n.kind = 'removed')
    from app.cases k join app.claim_targets t on t.case_id = k.id join app.claims c on c.id = t.claim_id
      cross join lateral (select count(distinct x.id)::integer as filed, count(distinct x.id) filter (where y.state = 'rejected')::integer as rejected,
          count(distinct x.id) filter (where y.state = 'rejected' and y.ended_at > now() - interval '90 days')::integer as recent
        from app.claims x join app.claim_targets y on y.claim_id = x.id where x.claimant_key = c.claimant_key or x.reporter_id = c.reporter_id) p
   where k.id = p_case and case when k.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end $$;

-- When the order of a court on this thing reached us, unless a person found it void.
create function app.order_on(p_kind text, p_id uuid) returns timestamptz language sql stable set search_path = '' as $$
  select min(o.received_at) from app.legal_orders o join app.cases k on k.id = o.case_id
    where k.target_kind = p_kind and k.target_id = p_id and coalesce(k.decision, 'remove') = 'remove' $$;
-- True when the claims are the whole reason of a removal. An order, or a report of something else, gets a removal of its own, which
-- no claimant takes back and no 21 days end.
create or replace function app.settle_claims(v app.cases, p_remove boolean) returns boolean language plpgsql set search_path = '' as $$
declare t app.claim_targets; v_any boolean := false;
begin
  for t in select * from app.claim_targets x where x.case_id = v.id and x.state = 'open' order by x.id for update loop
    v_any := true;
    if p_remove then update app.claim_targets set state = 'removed', return_at = now() + (app.clock('copyright_return')).decide_in, court_at = app.order_on(t.target_kind, t.target_id),
      restriction_id = app.restrict(t.target_kind, t.target_id, 'removal', 'claim', 'copyright', v.id) where id = t.id;
    else update app.claim_targets set state = 'rejected', ended_at = now() where id = t.id; end if;
  end loop;
  if p_remove then perform app.lift(c.answers, 'OWNER_PROVEN') from app.claims c join app.claim_targets x on x.claim_id = c.id where x.case_id = v.id and c.answers is not null;
  else update app.claim_targets x set court_at = app.order_on(v.target_kind, v.target_id) where x.target_kind = v.target_kind and x.target_id = v.target_id and x.state = 'removed' and x.court_at is not null; end if;
  return v_any and v.category = 'copyright';
end $$;
-- Ends one target. A case that was about this open claim alone needs nobody any more. The strike and the case of a removed one end
-- with it unless another removal of that case stands.
create or replace function app.end_claim(t app.claim_targets, p_state text, p_why text) returns void language plpgsql set search_path = '' as $$
begin
  update app.claim_targets set state = p_state, ended_at = now() where id = t.id;
  if t.restriction_id is null then
    if not exists (select from app.claim_targets x where x.case_id = t.case_id and x.state = 'open') and not exists (select from app.reports r where r.case_id = t.case_id)
      and not exists (select from app.restrictions r where r.case_id = t.case_id) and not exists (select from app.legal_orders o where o.case_id = t.case_id) then
      update app.cases set state = 'acknowledged', acknowledged_at = now(), version = version + 1 where id = t.case_id and state = 'open';
      update app.cases set state = 'closed', version = version + 1 where id = t.case_id and state = 'acknowledged';
    end if;
    return;
  end if;
  perform app.lift(t.restriction_id, p_why);
  if not exists (select from app.restrictions r where r.case_id = t.case_id and r.effect = 'removal' and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) then
    perform app.void_strikes(t.case_id);
    update app.cases set state = 'closed', version = version + 1 where id = t.case_id and state = 'decided';
  end if;
end $$;
-- Both lock the case first, as a decision does, and then look at the claim again.
create or replace function app.claim_withdraw(p_receipt text) returns boolean language plpgsql security definer set search_path = '' as $$
declare t app.claim_targets; v_any boolean := false;
begin
  perform from app.cases k where k.id in (select x.case_id from app.claim_targets x join app.claims c on c.id = x.claim_id where c.receipt = p_receipt) order by k.id for update;
  for t in select x.* from app.claim_targets x join app.claims c on c.id = x.claim_id where c.receipt = p_receipt and x.state in ('open', 'removed') order by x.id for update of x loop
    v_any := true; perform app.end_claim(t, 'withdrawn', 'WITHDRAWN');
  end loop;
  return v_any;
end $$;
create or replace function app.return_claims(p_now timestamptz) returns integer language plpgsql security definer set search_path = '' as $$
declare v_target uuid; t app.claim_targets; v_n integer := 0;
begin
  for v_target in select x.id from app.claim_targets x join app.cases k on k.id = x.case_id where x.state = 'removed' and x.court_at is null and x.return_at <= p_now
      order by x.return_at limit 200 for update of k skip locked loop
    select * into t from app.claim_targets x where x.id = v_target and x.state = 'removed' and x.court_at is null for update;
    if found then perform app.end_claim(t, 'returned', 'RETURNED'); v_n := v_n + 1; end if;
  end loop;
  return v_n;
end $$;
-- An order that comes in time holds the claim's 21 days; one that comes after them has its own three hours. Both sides hear of it.
create or replace function app.order_enter(p jsonb, out case_id uuid, out missing text[]) language plpgsql security definer set search_path = '' as $$
declare v_kind text := p ->> 'kind'; v_target uuid := (p ->> 'id')::uuid; v_received timestamptz := (p ->> 'receivedAt')::timestamptz; v_clock app.clocks := app.clock('court_order'); o app.legal_orders;
begin
  if not app.has_role('reviewer', 'senior') then raise exception 'not staff' using errcode = 'TS003'; end if;
  if app.owner_of(v_kind, v_target) is null then raise exception 'no such target' using errcode = 'TS001'; end if;
  case_id := app.join_case(v_kind, v_target, v_clock);
  insert into app.legal_orders as x (case_id, received_at, number, officer, law, links, entered_by)
      values (order_enter.case_id, v_received, p ->> 'number', p ->> 'officer', p ->> 'law', p ->> 'links', app.me())
    on conflict on constraint legal_orders_pkey do update set received_at = least(x.received_at, excluded.received_at), number = coalesce(excluded.number, x.number),
      officer = coalesce(excluded.officer, x.officer), law = coalesce(excluded.law, x.law), links = coalesce(excluded.links, x.links) returning * into o;
  update app.cases c set due_at = least(c.due_at, o.received_at + v_clock.decide_in) where c.id = order_enter.case_id;
  update app.claim_targets t set court_at = o.received_at where t.target_kind = v_kind and t.target_id = v_target and t.state in ('removed', 'returned') and t.court_at is null;
  missing := array_remove(array[case when o.number is null then 'number' end, case when o.officer is null then 'officer' end,
    case when o.law is null then 'law' end, case when o.links is null then 'links' end], null);
  perform app.log_act('order.enter', order_enter.case_id, v_target, case when cardinality(missing) = 0 then 'complete' else 'incomplete' end);
end $$;

revoke all on function app.guard_claim(), app.claim_lifted(), app.tell_claim(app.claim_targets, text), app.claim_filed(), app.claim_moved(), app.drama_of(text, uuid),
  app.claim_facts(app.notices), app.notice_claim(uuid), app.claim_state(text), app.case_claims(uuid), app.order_on(text, uuid) from public;
grant execute on function app.notice_claim(uuid), app.claim_state(text), app.case_claims(uuid) to app_user;
