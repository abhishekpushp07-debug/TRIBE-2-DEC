-- VD-705 · The legal clocks are rows that never change, an order names what it lacks, papers too, a closed case shows its four
-- times and nobody edits them, and an alert calls a person.

-- A change of the law is one more row with the day it begins on. A case keeps the row it was opened under.
create trigger clocks_kept before update or delete on app.clocks for each row execute function app.never_changes();
create function app.change_clock(p_category text, p_from date, p_in interval, p_source text) returns integer language plpgsql security definer set search_path = '' as $$
declare c app.clocks;
begin
  select * into c from app.clocks x where x.category = p_category order by x.version desc limit 1;
  if c.category is null then raise exception 'no such kind' using errcode = 'TS001'; end if;
  if p_from <= greatest(c.from_day, (now() at time zone 'Asia/Kolkata')::date) then raise exception 'a clock begins on a day to come' using errcode = 'TS004'; end if;
  insert into app.clocks (category, version, from_day, acknowledge_in, decide_in, rank, hide_first, sealed, open_to_all, source)
    values (c.category, c.version + 1, p_from, c.acknowledge_in, p_in, c.rank, c.hide_first, c.sealed, c.open_to_all, p_source);
  return c.version + 1;
end $$;

-- An order may be entered the day after it arrived: its clock is that of the day it arrived on.
create function app.order_clock(p_received timestamptz) returns app.clocks language sql stable set search_path = '' as $$
  select c from app.clocks c where c.category = 'court_order' and (c.version = 1 or c.from_day <= (p_received at time zone 'Asia/Kolkata')::date)
   order by c.version desc limit 1 $$;
alter table app.legal_orders add column papers jsonb not null default '[]' check (jsonb_typeof(papers) = 'array' and jsonb_array_length(papers) <= 20);
create function app.order_lacks(o app.legal_orders) returns text[] language sql immutable set search_path = '' as $$
  select array_remove(array[case when o.number is null then 'number' end, case when o.officer is null then 'officer' end, case when o.law is null then 'law' end,
    case when o.links is null then 'links' end, case when o.papers = '[]' then 'papers' end], null) $$;
create or replace function app.order_enter(p jsonb, out case_id uuid, out missing text[]) language plpgsql security definer set search_path = '' as $$
declare v_kind text := p ->> 'kind'; v_target uuid := (p ->> 'id')::uuid; v_received timestamptz := (p ->> 'receivedAt')::timestamptz;
  v_clock app.clocks := app.order_clock(v_received); o app.legal_orders;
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
  missing := app.order_lacks(o);
  perform app.log_act('order.enter', order_enter.case_id, v_target, case when cardinality(missing) = 0 then 'complete' else 'incomplete' end);
end $$;
-- A paper is a file in the store; here stands which one it is, once. Null adds nothing. Either way the answer is what the order still lacks.
create function app.order_paper(p_case uuid, p_paper jsonb) returns text[] language plpgsql security definer set search_path = '' as $$
declare o app.legal_orders;
begin
  if not app.has_role('reviewer', 'senior') then raise exception 'not staff' using errcode = 'TS003'; end if;
  select * into o from app.legal_orders x where x.case_id = p_case for update;
  if o.case_id is null then raise exception 'no such order' using errcode = 'TS001'; end if;
  if p_paper is not null and not o.papers @> jsonb_build_array(jsonb_build_object('sha256', p_paper ->> 'sha256')) then
    if jsonb_array_length(o.papers) = 20 then raise exception 'an order has twenty papers at most' using errcode = 'TS004'; end if;
    update app.legal_orders x set papers = x.papers || p_paper where x.case_id = p_case returning * into o;
    perform app.log_act('order.paper', p_case, null, 'sha256_' || left(p_paper ->> 'sha256', 32));
  end if;
  return app.order_lacks(o);
end $$;

-- The four times of a case: opened, due, decided, proved. decide_by is the due time that the decision was measured by; an appeal
-- later gives due_at a new meaning. proved_at: nothing of it is left at the edge.
alter table app.cases add column decide_by timestamptz, add column proved_at timestamptz;
create index cases_unproved_idx on app.cases (decided_at) where decided_at is not null and proved_at is null;
create function app.case_times() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then raise exception 'a case is kept' using errcode = 'TS004'; end if;
  if old.decided_at is null and new.decided_at is not null then new.decide_by := old.due_at; end if;
  if new.opened_at <> old.opened_at or new.acknowledged_at is distinct from coalesce(old.acknowledged_at, new.acknowledged_at)
    or (old.decided_at is null and new.due_at > old.due_at)                -- a graver report or an order makes it due sooner, nothing later
    or (old.decided_at is not null and new.due_at <> old.due_at and new.state <> 'appealed')
    or (old.decided_at is not null and (new.decided_at, new.decided_by, new.decision, new.in_time, new.decide_by)
      is distinct from (old.decided_at, old.decided_by, old.decision, old.in_time, old.decide_by))
    or new.proved_at is distinct from coalesce(old.proved_at, new.proved_at) or new.proved_at < new.decided_at
    or (new.proved_at is not null and new.decided_at is null)
  then raise exception 'the times of a case are kept' using errcode = 'TS004'; end if;
  return new;
end $$;
create trigger case_times before update or delete on app.cases for each row execute function app.case_times();
grant update (proved_at) on app.cases to app_worker;
-- Late: decided after its time, or not at all; and a removal that was still at the edge then.
create function app.case_late(c app.cases) returns boolean language sql stable set search_path = '' as $$
  select coalesce(not c.in_time, false) or (c.decision is null and c.due_at < now()) or (c.decision = 'remove' and coalesce(c.proved_at, now()) > coalesce(c.decide_by, c.due_at)) $$;
create or replace function app.monthly_report(p_month date) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_from timestamptz := p_month::timestamp at time zone 'Asia/Kolkata'; v_to timestamptz := (p_month + interval '1 month')::timestamp at time zone 'Asia/Kolkata';
begin
  if not app.has_role('senior', 'admin') then raise exception 'not allowed' using errcode = 'TS003'; end if;
  return jsonb_build_object(
    'month', to_char(p_month, 'YYYY-MM'),
    'reports', (select count(*) from app.reports r where r.created_at >= v_from and r.created_at < v_to),
    'cases', (select coalesce(jsonb_agg(to_jsonb(t) order by t.category), '[]') from (select c.category, count(*) as opened, count(c.decision) as decided, count(*) filter (where c.decision = 'remove') as removed,
      count(*) filter (where c.decision = 'label_ai') as labelled, count(*) filter (where app.case_late(c)) as late
      from app.cases c where c.opened_at >= v_from and c.opened_at < v_to group by c.category) t),
    'orders', (select count(*) from app.legal_orders o where o.received_at >= v_from and o.received_at < v_to),
    'foundByMachine', (select count(*) from app.restrictions r where r.source = 'match' and r.created_at >= v_from and r.created_at < v_to),
    'appeals', (select count(*) from app.appeals a where a.created_at >= v_from and a.created_at < v_to),
    'overturned', (select count(*) from app.appeals a where a.created_at >= v_from and a.created_at < v_to and a.outcome = 'overturned'),
    'claims', (select count(*) from app.claims c where c.created_at >= v_from and c.created_at < v_to),
    'returned', (select count(*) from app.claim_targets t where t.state = 'returned' and t.ended_at >= v_from and t.ended_at < v_to),
    'late', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'category', c.category, 'openedAt', c.opened_at, 'dueAt', coalesce(c.decide_by, c.due_at),
      'decidedAt', c.decided_at, 'provedAt', c.proved_at) order by coalesce(c.decide_by, c.due_at), c.id), '[]')
      from app.cases c where not c.sealed and c.opened_at >= v_from and c.opened_at < v_to and app.case_late(c)));
end $$;

-- An alert calls one person. ring_at: when their phones ring, null when nothing is left to do. The scan writes the row and knows no
-- sender; the sender takes the row and changes no case.
alter table app.case_alerts drop constraint case_alerts_kind_check, add constraint case_alerts_kind_check check (kind ~ '^[a-z][a-z_]{2,19}$'),
  add column to_id uuid references app.accounts (id), add column ring_at timestamptz, add column sent_at timestamptz;
create index case_alerts_ring_idx on app.case_alerts (ring_at) where ring_at is not null;
create index case_alerts_to_idx on app.case_alerts (to_id);
grant update (ring_at, sent_at) on app.case_alerts to app_worker;
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, why) values ('case_alerts', 'to_id = $1', 'whom of the staff an alert called');
alter table app.data_map force row level security;
-- Who of the staff may judge a case, in an order of the case's own, so that all share the calls.
create function app.may_judge(c app.cases, p_at timestamptz) returns uuid[] language sql stable security definer set search_path = '' as $$
  select array_agg(x.id order by md5(x.id::text || c.id::text)) from (select distinct r.account_id as id from app.staff_roles r
      where r.role = any (case when c.sealed then '{child_safety}' when c.category = 'channel_end' or c.second_by is not null then '{senior}' else '{reviewer,senior}' end::text[])
        and r.ended_at is null and r.starts_at <= p_at and r.ends_at > p_at) x
   where x.id is distinct from app.owner_of(c.target_kind, c.target_id) and x.id is distinct from c.second_by and not (c.state = 'appealed' and x.id is not distinct from c.decided_by)
     and not exists (select from app.reports p where p.case_id = c.id and p.reporter_id = x.id) $$;
-- Whom the next alert of a case calls: each step another one, and first those with a phone in front. Only the worker sees the
-- phones, in the jobs that ring them. The duty list of VD-707.09 goes before this order when it is there.
create function app.on_duty(c app.cases, p_step integer, p_at timestamptz) returns uuid language sql stable set search_path = '' as $$
  with line as (select w.id, count(*) over () as people, row_number() over (order by exists (select from app.devices d where d.account_id = w.id and app.phone_live(d)) desc, w.place) - 1 as place
      from unnest(app.may_judge(c, p_at)) with ordinality w (id, place))
  select id from line where place = p_step % people $$;

-- Who found the same thing harmless before, under the same rule. For a drama that look counts until a new file of it comes out.
create or replace function app.cleared_by(v app.cases) returns uuid language sql stable set search_path = '' as $$
  select c.decided_by from app.cases c where c.target_kind = v.target_kind and c.target_id = v.target_id and c.media_id is not distinct from v.media_id
    and c.category = v.category and c.decision = 'no_breach'
    and not exists (select from app.media_assets m left join app.episodes e on e.media_id = m.id and e.state = 'published' where v.target_kind = 'drama' and m.drama_id = v.target_id
      and m.state = 'ready' and (m.kind <> 'episode' or e.id is not null) and greatest(m.created_at, e.published_at) > c.decided_at)
   order by c.decided_at desc limit 1 $$;

revoke all on function app.change_clock(text, date, interval, text), app.order_clock(timestamptz), app.order_lacks(app.legal_orders), app.order_paper(uuid, jsonb), app.case_times(),
  app.case_late(app.cases), app.may_judge(app.cases, timestamptz), app.on_duty(app.cases, integer, timestamptz) from public;
grant execute on function app.order_paper(uuid, jsonb) to app_user;
grant execute on function app.change_clock(text, date, interval, text), app.order_lacks(app.legal_orders), app.may_judge(app.cases, timestamptz),
  app.on_duty(app.cases, integer, timestamptz) to app_worker;
