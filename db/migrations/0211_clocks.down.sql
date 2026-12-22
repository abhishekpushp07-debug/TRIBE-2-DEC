-- The three functions below are those of 0036, 0037 and 0039 again.
create or replace function app.cleared_by(v app.cases) returns uuid language sql stable set search_path = '' as $$
  select c.decided_by from app.cases c where c.target_kind = v.target_kind and c.target_id = v.target_id and c.media_id is not distinct from v.media_id
    and c.category = v.category and c.decision = 'no_breach' order by c.decided_at desc limit 1 $$;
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
create or replace function app.monthly_report(p_month date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_from timestamptz := p_month::timestamp at time zone 'Asia/Kolkata'; v_to timestamptz := (p_month + interval '1 month')::timestamp at time zone 'Asia/Kolkata';
begin
  if not app.has_role('senior', 'admin') then raise exception 'not allowed' using errcode = 'TS003'; end if;
  return jsonb_build_object(
    'month', to_char(p_month, 'YYYY-MM'),
    'reports', (select count(*) from app.reports r where r.created_at >= v_from and r.created_at < v_to),
    'cases', (select coalesce(jsonb_agg(to_jsonb(t) order by t.category), '[]') from (select c.category, count(*) as opened, count(c.decision) as decided, count(*) filter (where c.decision = 'remove') as removed,
      count(*) filter (where c.decision = 'label_ai') as labelled, count(*) filter (where c.in_time = false or (c.decision is null and c.due_at < now())) as late
      from app.cases c where c.opened_at >= v_from and c.opened_at < v_to group by c.category) t),
    'orders', (select count(*) from app.legal_orders o where o.received_at >= v_from and o.received_at < v_to),
    'foundByMachine', (select count(*) from app.restrictions r where r.source = 'match' and r.created_at >= v_from and r.created_at < v_to),
    'appeals', (select count(*) from app.appeals a where a.created_at >= v_from and a.created_at < v_to),
    'overturned', (select count(*) from app.appeals a where a.created_at >= v_from and a.created_at < v_to and a.outcome = 'overturned'),
    'claims', (select count(*) from app.claims c where c.created_at >= v_from and c.created_at < v_to),
    'returned', (select count(*) from app.claim_targets t where t.state = 'returned' and t.ended_at >= v_from and t.ended_at < v_to),
    'late', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'category', c.category, 'dueAt', c.due_at, 'decidedAt', c.decided_at) order by c.due_at), '[]')
      from app.cases c where not c.sealed and c.opened_at >= v_from and c.opened_at < v_to and (c.in_time = false or (c.decision is null and c.due_at < now()))));
end $$;
alter table app.data_map no force row level security;
delete from app.data_map where relation = 'case_alerts';
alter table app.data_map force row level security;
drop function app.on_duty(app.cases, integer, timestamptz, uuid[]), app.may_judge(app.cases, timestamptz);
alter table app.case_alerts no force row level security;
delete from app.case_alerts where kind not in ('unowned', 'acknowledge', 'half', 'three_quarters', 'last', 'late', 'appeal', 'return', 'second');
alter table app.case_alerts force row level security;
drop index app.case_alerts_to_idx;
drop index app.case_alerts_ring_idx;
alter table app.case_alerts drop column to_id, drop column ring_at, drop column sent_at, drop constraint case_alerts_kind_check,
  add constraint case_alerts_kind_check check (kind in ('unowned', 'acknowledge', 'half', 'three_quarters', 'last', 'late', 'appeal', 'return', 'second'));
drop trigger case_times on app.cases;
drop function app.case_late(app.cases), app.case_times(), app.order_paper(uuid, jsonb), app.order_lacks(app.legal_orders), app.order_clock(timestamptz),
  app.change_clock(text, date, interval, text);
drop index app.cases_unproved_idx;
alter table app.cases drop column decide_by, drop column proved_at;
alter table app.legal_orders drop column papers;
drop trigger clocks_kept on app.clocks;
