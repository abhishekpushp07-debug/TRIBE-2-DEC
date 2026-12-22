drop trigger claim_moved on app.claim_targets;
drop trigger claim_filed on app.claim_targets;
drop trigger claim_lifted on app.restriction_lifts;
drop trigger guard_claim on app.claim_targets;
drop function app.case_claims(uuid), app.claim_state(text), app.notice_claim(uuid);
drop function app.claim_facts(app.notices), app.claim_moved(), app.claim_filed(), app.tell_claim(app.claim_targets, text), app.claim_lifted(), app.guard_claim();
create function app.claim_state(p_receipt text, out work text, out "createdAt" timestamptz, out targets jsonb) returns setof record
language sql stable security definer set search_path = '' as $$
  select c.work, c.created_at, (select jsonb_agg(jsonb_build_object('kind', t.target_kind, 'id', t.target_id,
      'state', t.state, 'dueAt', k.due_at, 'returnAt', t.return_at, 'courtOrder', t.court_at is not null, 'counter', t.counter_words, 'counteredAt', t.countered_at) order by t.id)
    from app.claim_targets t join app.cases k on k.id = t.case_id where t.claim_id = c.id) from app.claims c where c.receipt = p_receipt $$;
revoke all on function app.claim_state(text) from public;
grant execute on function app.claim_state(text) to app_user;
create or replace function app.file_claim(p jsonb, p_claimant bytea, p_claimant_key bytea, p_keys jsonb, out outcome text, out receipt text, out due timestamptz, out wait integer)
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := app.me(); v_old app.claims; v_id uuid; v_kind text := p ->> 'kind'; v_clock app.clocks := app.clock('copyright'); v_target uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(concat('claim:', v_me, ':', p ->> 'key'), 0));
  select * into v_old from app.claims c where c.submission_key = p ->> 'key' and c.reporter_id is not distinct from v_me;
  if v_old.id is not null then
    receipt := v_old.receipt; outcome := case when v_old.body_hash = p ->> 'hash' then 'replayed' else 'conflict' end;
    due := v_old.created_at + v_clock.decide_in; return;
  end if;
  for v_target in select t::uuid from jsonb_array_elements_text(p -> 'ids') t loop
    if not app.reportable(v_kind, v_target) then outcome := 'unknown'; return; end if;
  end loop;
  wait := app.velocity('claim', p_keys);
  if wait > 0 then outcome := 'limited'; return; end if;
  insert into app.claims (receipt, submission_key, body_hash, reporter_id, claimant, claimant_key, work, proof, hard)
    values (p ->> 'receipt', p ->> 'key', p ->> 'hash', v_me, p_claimant, p_claimant_key, p ->> 'work', p ->> 'proof',
      3 <= (select count(distinct t.claim_id) from app.claim_targets t join app.claims c on c.id = t.claim_id
        where c.claimant_key = p_claimant_key and t.state = 'rejected' and t.ended_at > now() - interval '90 days')) returning id into v_id;
  insert into app.claim_targets (claim_id, target_kind, target_id, case_id)
    select v_id, v_kind, t::uuid, app.join_case(v_kind, t::uuid, v_clock) from (select distinct jsonb_array_elements_text(p -> 'ids') as t order by 1) x;
  outcome := 'filed'; receipt := p ->> 'receipt'; due := now() + v_clock.decide_in;
end $$;
create or replace function app.settle_claims(v app.cases, p_remove boolean) returns boolean language plpgsql set search_path = '' as $$
declare t app.claim_targets; v_any boolean := false;
begin
  for t in select * from app.claim_targets x where x.case_id = v.id and x.state = 'open' order by x.id for update loop
    v_any := true;
    if p_remove then update app.claim_targets set state = 'removed', return_at = now() + (app.clock('copyright_return')).decide_in,
      restriction_id = app.restrict(t.target_kind, t.target_id, 'removal', 'claim', v.category, v.id) where id = t.id;
    else update app.claim_targets set state = 'rejected', ended_at = now() where id = t.id; end if;
  end loop;
  if p_remove then perform app.lift(c.answers, 'OWNER_PROVEN') from app.claims c join app.claim_targets x on x.claim_id = c.id where x.case_id = v.id and c.answers is not null; end if;
  return v_any;
end $$;
create or replace function app.end_claim(t app.claim_targets, p_state text, p_why text) returns void language plpgsql set search_path = '' as $$
begin
  update app.claim_targets set state = p_state, ended_at = now() where id = t.id;
  if t.restriction_id is null then return; end if;
  perform app.lift(t.restriction_id, p_why);
  if not exists (select from app.claim_targets x where x.case_id = t.case_id and x.state = 'removed') then
    perform app.void_strikes(t.case_id);
    update app.cases set state = 'closed', version = version + 1 where id = t.case_id and state = 'decided';
  end if;
end $$;
create or replace function app.claim_withdraw(p_receipt text) returns boolean language plpgsql security definer set search_path = '' as $$
declare t app.claim_targets; v_any boolean := false;
begin
  for t in select x.* from app.claim_targets x join app.claims c on c.id = x.claim_id where c.receipt = p_receipt and x.state in ('open', 'removed') order by x.id for update of x loop
    v_any := true; perform app.end_claim(t, 'withdrawn', 'WITHDRAWN');
  end loop;
  return v_any;
end $$;
create or replace function app.return_claims(p_now timestamptz) returns integer language plpgsql security definer set search_path = '' as $$
declare t app.claim_targets; v_n integer := 0;
begin
  for t in select * from app.claim_targets x where x.state = 'removed' and x.court_at is null and x.return_at <= p_now
      order by x.return_at limit 200 for update skip locked loop
    perform app.end_claim(t, 'returned', 'RETURNED'); v_n := v_n + 1;
  end loop;
  return v_n;
end $$;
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
  update app.claim_targets t set court_at = now() where t.target_kind = v_kind and t.target_id = v_target and t.state = 'removed' and t.court_at is null;
  missing := array_remove(array[case when o.number is null then 'number' end, case when o.officer is null then 'officer' end,
    case when o.law is null then 'law' end, case when o.links is null then 'links' end], null);
  perform app.log_act('order.enter', order_enter.case_id, v_target, case when cardinality(missing) = 0 then 'complete' else 'incomplete' end);
end $$;
drop function app.order_on(text, uuid), app.drama_of(app.claim_targets);
-- Takes this migration's words out of the two lists and leaves the others.
delete from app.notices where claim_target_id is not null;
delete from app.otp_challenges where purpose = 'claim';
do $$ declare w record; begin
  for w in select conrelid::regclass::text as tab, conname as con, regexp_replace(pg_get_expr(conbin, conrelid), ' OR \((kind|purpose) = ANY \(''\{claim[a-z_,]*\}''::text\[\]\)\)', '') as rest
      from pg_constraint where conname in ('notices_kind_check', 'otp_challenges_purpose_check') and connamespace = 'app'::regnamespace loop
    execute format('alter table %s drop constraint %I, add constraint %I check (%s)', w.tab, w.con, w.con, w.rest);
  end loop;
end $$;
drop index app.notices_claim_idx;
alter table app.notices drop constraint notices_reader_check, drop column claim_target_id, alter column owner_id set not null;
alter table app.claims drop column reached;
