-- VD phase 7 · Safety, part 1: staff roles, legal clocks, limits, cases and reports.
-- The API's login never writes these tables. It calls functions that run as the migrator, which row security also binds:
-- they may touch rows only while one of the two programs is the login (app.by_program()).
create function app.by_program() returns boolean language sql stable parallel safe set search_path = '' as $$
  select session_user in ('app_user', 'app_worker') $$;
revoke all on function app.by_program() from public;

-- app.me() inside those functions: the same check as for the API, current epoch included.
create policy session_epochs_program on app.session_epochs for select to owner_migrator
  using (app.by_program() and actor_id = (select app.actor_id()) and epoch = (select app.session_epoch()));
create policy accounts_program on app.accounts for select to owner_migrator using ((select app.by_program()));
create policy channels_program on app.channels for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
create policy dramas_program   on app.dramas   for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
create policy episodes_program on app.episodes for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));

-- Staff act through ordinary accounts. A role always ends, and nobody gives one to themselves.
create table app.staff_roles (
  id         uuid primary key default uuidv7(),
  account_id uuid not null references app.accounts (id),
  role       text not null check (role in ('reviewer', 'senior', 'child_safety', 'admin')),
  starts_at  timestamptz not null default now(),
  ends_at    timestamptz not null,
  granted_by uuid references app.accounts (id),                            -- null only for the first admin (an operator command)
  ended_at   timestamptz,
  ended_by   uuid references app.accounts (id),
  check (granted_by is distinct from account_id),
  check (granted_by is not null or role = 'admin'),
  check (ends_at > starts_at and ends_at <= starts_at + interval '366 days')
);
create index staff_roles_account_idx on app.staff_roles (account_id, role);
create index staff_roles_granted_idx on app.staff_roles (granted_by);
create index staff_roles_ended_idx on app.staff_roles (ended_by);

create function app.has_role(variadic p_roles text[]) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.staff_roles r where r.account_id = (select app.me()) and r.role = any (p_roles)
    and r.ended_at is null and now() >= r.starts_at and now() < r.ends_at) $$;
revoke all on function app.has_role(text[]) from public;
grant execute on function app.has_role(text[]) to app_user;

-- What the law and our own promise give each kind of report. A change is a new version with its first day; a case keeps
-- the version it started with. rank: what is looked at first. hide_first: hidden at once, then a person looks.
create table app.clocks (
  category       text not null check (category ~ '^[a-z][a-z_]{2,29}$'),
  version        integer not null check (version > 0),
  from_day       date not null,
  acknowledge_in interval not null default '24 hours',
  decide_in      interval not null,
  rank           smallint not null check (rank between 1 and 9),
  hide_first     boolean not null default false,
  sealed         boolean not null default false,
  open_to_all    boolean not null default true,                            -- a public report may name it
  source         text not null check (source <> ''),
  primary key (category, version)
);
insert into app.clocks (category, version, from_day, decide_in, rank, hide_first, sealed, open_to_all, source)
select c, 1, date '2026-12-22', d::interval, r, h, s, o, 'India IT Rules 2021 as amended, read 22 December 2026, a lawyer confirms: ' || w
from (values
  ('child_safety',     '2 hours',  1, true,  true,  true,  'a child in sexual content, taken as strictly as intimate pictures'),
  ('intimate_image',   '2 hours',  2, true,  false, true,  'intimate or nude picture of a person, reported by or for them'),
  ('impersonation',    '2 hours',  2, true,  false, true,  'impersonation or morphed picture, reported by or for the person'),
  ('court_order',      '3 hours',  3, false, false, false, 'court or government order'),
  ('nudity',           '36 hours', 4, false, false, true,  'removal request'),
  ('violence',         '36 hours', 4, false, false, true,  'removal request'),
  ('hate',             '36 hours', 4, false, false, true,  'removal request'),
  ('harassment',       '36 hours', 4, false, false, true,  'removal request'),
  ('privacy',          '36 hours', 4, false, false, true,  'removal request'),
  ('copyright',        '36 hours', 4, false, false, true,  'removal request, and Copyright Rules 2013 rule 75'),
  ('unlabelled_ai',    '36 hours', 4, false, false, true,  'removal request, synthetic media without its label'),
  ('spam',             '7 days',   5, false, false, true,  'complaint'),
  ('age_rating',       '7 days',   5, false, false, true,  'complaint'),
  ('delete_account',   '7 days',   5, false, false, true,  'request by a person who cannot open the app'),
  ('other',            '7 days',   5, false, false, true,  'complaint'),
  ('copyright_return', '21 days',  5, false, false, false, 'Copyright Rules 2013 rule 75: may come back without a court order')
) as t (c, d, r, h, s, o, w);

create function app.clock(p_category text) returns app.clocks language sql stable set search_path = '' as $$
  select c from app.clocks c where c.category = p_category and c.from_day <= (now() at time zone 'Asia/Kolkata')::date
   order by c.version desc limit 1 $$;
revoke all on function app.clock(text) from public;
grant execute on function app.clock(text) to app_user, app_worker;

-- Limits that hold over every process (also VD-723). A window slides: the last window's count fades as this one fills.
create table app.velocity_rules (
  action text not null check (action ~ '^[a-z][a-z_]{2,29}$'),
  scope  text not null check (scope ~ '^[a-z][a-z_]{2,29}$'),              -- what the caller counts by: viewer, address, target…
  every  interval not null,
  most   integer not null check (most > 0),
  primary key (action, scope, every)
);
create table app.velocity_counts (
  action text not null,
  scope  text not null,
  every  interval not null,
  key    text not null check (length(key) between 1 and 80),               -- an id or a keyed hash, never an address or a number
  bucket timestamptz not null,
  n      integer not null,
  primary key (action, scope, every, key, bucket)
);
create index velocity_counts_bucket_idx on app.velocity_counts (bucket);
-- One person files at most 20 reports an hour. Behind one address sit thousands, so that limit only stops a machine.
insert into app.velocity_rules (action, scope, every, most) values
  ('hide_first', 'viewer', '1 day', 3), ('hide_first', 'address', '1 day', 20),
  ('report', 'viewer', '1 hour', 20), ('report', 'address', '1 hour', 3000), ('report', 'target', '1 hour', 5000);

-- 0: go on, and it is counted. Above 0: seconds to wait, and nothing is counted. A scope without a key is not checked.
create function app.velocity(p_action text, p_keys jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare v_wait integer;
begin
  with rule as (
    select r.scope, r.every, r.most, p_keys ->> r.scope as key, date_bin(r.every, now(), 'epoch') as bucket
      from app.velocity_rules r where r.action = p_action and p_keys ->> r.scope is not null order by r.scope, r.every
  ), hit as (
    insert into app.velocity_counts as c (action, scope, every, key, bucket, n) select p_action, scope, every, key, bucket, 1 from rule
      on conflict (action, scope, every, key, bucket) do update set n = c.n + 1 returning c.scope, c.every, c.key, c.bucket, c.n
  )
  select max(greatest(1, ceil(extract(epoch from h.bucket + h.every - now())))) into v_wait
    from hit h join rule r using (scope, every)
    left join app.velocity_counts p on (p.action, p.scope, p.every, p.key, p.bucket) = (p_action, h.scope, h.every, h.key, h.bucket - h.every)
   where h.n + coalesce(p.n, 0) * (1 - extract(epoch from now() - h.bucket) / extract(epoch from h.every)) > r.most;
  if v_wait is null then return 0; end if;
  update app.velocity_counts c set n = c.n - 1 from app.velocity_rules r
   where r.action = p_action and (c.action, c.scope, c.every, c.key, c.bucket)
       = (r.action, r.scope, r.every, p_keys ->> r.scope, date_bin(r.every, now(), 'epoch'));
  return v_wait;
end $$;
revoke all on function app.velocity(text, jsonb) from public;
grant execute on function app.velocity(text, jsonb) to app_user, app_worker;

-- One open case per target. Later reports join it: they may tighten its clock, never loosen it.
create table app.cases (
  id             uuid primary key default uuidv7(),
  target_kind    text not null check (target_kind in ('drama', 'episode', 'channel', 'comment', 'account', 'service')),
  target_id      uuid not null,
  category       text not null,
  clock_version  integer not null,
  rank           smallint not null,
  sealed         boolean not null,
  state          text not null default 'open' check (state in ('open', 'acknowledged', 'decided', 'appealed', 'closed')),
  owner_id       uuid references app.accounts (id),                        -- the staff member who looks at it
  version        integer not null default 1,
  reports        integer not null default 0,
  opened_at      timestamptz not null default now(),
  acknowledge_by timestamptz not null,
  due_at         timestamptz not null,
  acknowledged_at timestamptz,
  decided_at     timestamptz,
  decided_by     uuid references app.accounts (id),
  decision       text check (decision in ('no_breach', 'remove', 'label_ai', 'answered')),
  in_time        boolean,
  outside        text check (outside in ('to_assess', 'to_file', 'filed', 'not_needed')),  -- the report to the authorities: a fact of its own
  outside_at     timestamptz,
  outside_by     uuid references app.accounts (id),
  foreign key (category, clock_version) references app.clocks (category, version),
  check (state = 'open' or acknowledged_at is not null)
);
create unique index cases_one_open_idx on app.cases (target_kind, target_id) where state in ('open', 'acknowledged');
create index cases_target_idx on app.cases (target_kind, target_id);
create index cases_due_idx on app.cases (sealed desc, due_at, id) where state in ('open', 'acknowledged', 'appealed');
create index cases_clock_idx on app.cases (category, clock_version);
create index cases_owner_idx on app.cases (owner_id);
create index cases_decided_idx on app.cases (decided_by);
create index cases_outside_idx on app.cases (outside_by);

create function app.guard_case() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.state <> new.state and (old.state, new.state) not in (('open', 'acknowledged'), ('acknowledged', 'decided'), ('acknowledged', 'closed'),
      ('decided', 'appealed'), ('decided', 'closed'), ('appealed', 'closed')) then
    raise exception 'a case does not move from % to %', old.state, new.state using errcode = 'TS004';
  end if;
  return new;
end $$;
create trigger guard_case before update of state on app.cases for each row execute function app.guard_case();

-- One row per case and warning; the worker writes it, so a second round adds nothing.
create table app.case_alerts (
  case_id uuid not null references app.cases (id),
  kind    text not null check (kind in ('unowned', 'acknowledge', 'half', 'last', 'late', 'return')),
  at      timestamptz not null default now(),
  primary key (case_id, kind)
);

create table app.reports (
  id             uuid primary key default uuidv7(),
  receipt        text not null unique check (receipt ~ '^R[0-9A-HJKMNP-TV-Z]{16}$'),
  submission_key text not null check (submission_key ~ '^[A-Za-z0-9_-]{8,128}$'),
  body_hash      text not null check (body_hash ~ '^[0-9a-f]{64}$'),
  reporter_id    uuid references app.accounts (id),                        -- null: reported signed out
  viewer_id      uuid,                                                     -- a guest's viewer ticket
  case_id        uuid not null references app.cases (id),
  target_kind    text not null,
  target_id      uuid not null,
  media_id       uuid,                                                     -- the file that was live when it was reported
  category       text not null,
  text           text not null check (char_length(text) <= 1000),
  contact        bytea,                                                    -- encrypted by the API; only for the reply
  created_at     timestamptz not null default now(),
  unique nulls not distinct (reporter_id, submission_key)
);
create index reports_reporter_idx on app.reports (reporter_id, created_at desc);
create index reports_case_idx on app.reports (case_id);

-- Was this ever public? A draft and an unknown id give the same answer. Comments arrive with their own table later.
create function app.reportable(p_kind text, p_id uuid) returns boolean language plpgsql stable set search_path = '' as $$
declare v_ok boolean := p_kind = 'service';
begin
  case p_kind
    when 'drama' then select published_at is not null into v_ok from app.dramas where id = p_id;
    when 'episode' then select published_at is not null into v_ok from app.episodes where id = p_id;
    when 'channel' then select true into v_ok from app.channels where id = p_id;
    when 'account' then select true into v_ok from app.accounts where id = p_id;
    when 'comment' then
      if to_regclass('app.comments') is not null then execute 'select true from app.comments where id = $1' into v_ok using p_id; end if;
    else null;
  end case;
  return coalesce(v_ok, false);
end $$;
revoke all on function app.reportable(text, uuid) from public;

create function app.join_case(p_kind text, p_id uuid, p_clock app.clocks) returns uuid language sql set search_path = '' as $$
  insert into app.cases as c (target_kind, target_id, category, clock_version, rank, sealed, outside, reports, acknowledge_by, due_at)
    values (p_kind, p_id, p_clock.category, p_clock.version, p_clock.rank, p_clock.sealed, case when p_clock.sealed then 'to_assess' end, 1,
      now() + p_clock.acknowledge_in, now() + p_clock.decide_in)
  on conflict (target_kind, target_id) where state in ('open', 'acknowledged') do update set
    reports = c.reports + 1, acknowledge_by = least(c.acknowledge_by, excluded.acknowledge_by), due_at = least(c.due_at, excluded.due_at),
    category = case when excluded.rank < c.rank then excluded.category else c.category end,
    clock_version = case when excluded.rank < c.rank then excluded.clock_version else c.clock_version end,
    rank = least(c.rank, excluded.rank), sealed = c.sealed or excluded.sealed, outside = coalesce(c.outside, excluded.outside),
    -- A graver report makes an older view of the case stale; a case that becomes sealed leaves its ordinary reviewer.
    version = c.version + (excluded.rank < c.rank)::integer,
    owner_id = case when excluded.sealed and not c.sealed then null else c.owner_id end
  returning id $$;
revoke all on function app.join_case(text, uuid, app.clocks) from public;

-- p: receipt, key, hash, kind, id, category, text, viewer. outcome: filed, replayed, conflict, category, unknown, limited.
create function app.file_report(p jsonb, p_contact bytea, p_keys jsonb, out outcome text, out receipt text, out wait integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := app.me(); v_id uuid := uuidv7(); v_kind text := p ->> 'kind'; v_target uuid := (p ->> 'id')::uuid;
  v_clock app.clocks := app.clock(p ->> 'category'); v_old app.reports;
begin
  perform pg_advisory_xact_lock(hashtextextended(concat(v_me, ':', p ->> 'key'), 0));   -- the same send twice at once
  select * into v_old from app.reports r where r.submission_key = p ->> 'key' and r.reporter_id is not distinct from v_me;
  if v_old.id is not null then
    receipt := v_old.receipt; outcome := case when v_old.body_hash = p ->> 'hash' then 'replayed' else 'conflict' end; return;
  end if;
  if v_clock.open_to_all is not true then outcome := 'category'; return; end if;
  if v_kind = 'service' then v_target := v_id; end if;                    -- about the service itself: a case of its own
  if not app.reportable(v_kind, v_target) then outcome := 'unknown'; return; end if;
  wait := app.velocity('report', p_keys || jsonb_build_object('target', v_target));
  if wait > 0 then outcome := 'limited'; return; end if;
  insert into app.reports (id, receipt, submission_key, body_hash, reporter_id, viewer_id, case_id, target_kind, target_id, media_id, category, text, contact)
    values (v_id, p ->> 'receipt', p ->> 'key', p ->> 'hash', v_me, case when v_me is null then (p ->> 'viewer')::uuid end, app.join_case(v_kind, v_target, v_clock), v_kind, v_target,
      (select e.media_id from app.episodes e where v_kind = 'episode' and e.id = v_target), v_clock.category, coalesce(p ->> 'text', ''), p_contact);
  if v_clock.hide_first then perform app.hide_first(v_kind, v_target, v_clock.category, p_keys); end if;  -- 0036
  outcome := 'filed'; receipt := p ->> 'receipt';
end $$;
create function app.report_state(p_receipt text) returns text language sql stable security definer set search_path = '' as $$
  select case c.state when 'open' then 'received' when 'acknowledged' then 'in_review' else 'decided' end
    from app.reports r join app.cases c on c.id = r.case_id where r.receipt = p_receipt $$;
revoke all on function app.file_report(jsonb, bytea, jsonb), app.report_state(text) from public;
grant execute on function app.file_report(jsonb, bytea, jsonb), app.report_state(text) to app_user;

-- Whose thing is it? Null when nothing with this id exists.
create function app.owner_of(p_kind text, p_id uuid) returns uuid language plpgsql stable set search_path = '' as $$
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
revoke all on function app.owner_of(text, uuid) from public;

-- Staff: every entry and every decision leaves one audit row with ids and codes only, never a text, phone or token.
create policy audit_program on app.audit_log for insert to owner_migrator
  with check (app.by_program() and actor_kind = 'actor' and actor_ref = (select app.actor_id())::text);
create policy sessions_program on app.sessions for select to owner_migrator
  using (app.by_program() and account_id = (select app.me()));
create function app.audit(p_action text, p_subject text, p_detail jsonb default '{}') returns void language sql set search_path = '' as $$
  insert into app.audit_log (actor_kind, actor_ref, action, subject, detail) values ('actor', app.actor_id()::text, p_action, p_subject, p_detail) $$;
revoke all on function app.audit(text, text, jsonb) from public;

-- The staff door: an active role, a session that is not shared, and a sign-in of the last 12 hours.
create function app.staff_enter(p_session uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if app.has_role('reviewer', 'senior', 'child_safety', 'admin') and exists (select from app.sessions s
      where s.id = p_session and not s.shared and s.revoked_at is null and s.created_at > now() - interval '12 hours') then return true; end if;
  if exists (select from app.staff_roles r where r.account_id = app.me()) then perform app.audit('staff.refused', null); end if;
  return false;
end $$;

-- The case, locked, for a staff member who may act on it. A case of another kind of staff looks like no case.
create function app.staff_case(p_case uuid, p_version integer) returns app.cases language plpgsql set search_path = '' as $$
declare v app.cases;
begin
  select * into v from app.cases where id = p_case for update;
  if v.id is null or not (case when v.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end) then
    raise exception 'no such case' using errcode = 'TS001'; end if;
  if v.version is distinct from p_version then raise exception 'the case has changed' using errcode = 'TS002'; end if;
  if app.owner_of(v.target_kind, v.target_id) = app.me() or exists (select from app.reports r where r.case_id = v.id and r.reporter_id = app.me()) then
    raise exception 'nobody judges their own thing' using errcode = 'TS003'; end if;
  return v;
end $$;
revoke all on function app.staff_case(uuid, integer) from public;

create function app.case_claim(p_case uuid, p_version integer) returns integer language plpgsql security definer set search_path = '' as $$
declare v app.cases := app.staff_case(p_case, p_version);
begin
  if v.owner_id is not null and v.owner_id <> app.me() and not app.has_role('senior') then
    raise exception 'another reviewer has it' using errcode = 'TS004'; end if;
  update app.cases set state = 'acknowledged', owner_id = app.me(), acknowledged_at = coalesce(acknowledged_at, now()), version = version + 1 where id = v.id;
  perform app.audit('case.claim', v.id::text);
  return v.version + 1;
end $$;
create function app.case_outside(p_case uuid, p_version integer, p_state text) returns integer language plpgsql security definer set search_path = '' as $$
declare v app.cases := app.staff_case(p_case, p_version);
begin
  if v.outside is null or v.outside = 'filed' then raise exception 'nothing to file' using errcode = 'TS004'; end if;
  update app.cases set outside = p_state, version = version + 1, outside_at = case when p_state = 'filed' then now() end,
    outside_by = case when p_state = 'filed' then app.me() end where id = v.id;
  perform app.audit('case.outside', v.id::text, jsonb_build_object('state', p_state));
  return v.version + 1;
end $$;
create function app.case_open(p_kind text, p_id uuid, p_category text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_clock app.clocks := app.clock(p_category); v_case uuid;
begin
  if not app.has_role('reviewer', 'senior', 'child_safety') then raise exception 'not staff' using errcode = 'TS003'; end if;
  if v_clock.category is null or app.owner_of(p_kind, p_id) is null then raise exception 'no such target' using errcode = 'TS001'; end if;
  v_case := app.join_case(p_kind, p_id, v_clock);
  perform app.audit('case.open', v_case::text, jsonb_build_object('category', p_category));
  return v_case;
end $$;
-- The only way to the words of a report: it writes who read them. contact stays sealed; the API holds the key.
create function app.case_file(p_case uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  select to_jsonb(c) || jsonb_build_object('reports', coalesce((select jsonb_agg(jsonb_build_object('receipt', r.receipt, 'category', r.category, 'text', r.text,
      'contact', encode(r.contact, 'base64'), 'member', r.reporter_id is not null, 'mediaId', r.media_id, 'createdAt', r.created_at) order by r.created_at desc)
      from (select * from app.reports x where x.case_id = c.id order by x.created_at desc limit 200) r), '[]')) into v
    from app.cases c where c.id = p_case and case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end;
  if v is null then raise exception 'no such case' using errcode = 'TS001'; end if;
  perform app.audit('case.read', p_case::text);
  return v;
end $$;
do $$ declare f text; begin
  foreach f in array array['app.staff_enter(uuid)', 'app.case_claim(uuid, integer)', 'app.case_outside(uuid, integer, text)', 'app.case_open(text, uuid, text)', 'app.case_file(uuid)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
end $$;

alter table app.case_alerts     enable row level security; alter table app.case_alerts     force row level security;
create policy case_alerts_staff on app.case_alerts for select to app_user using (exists (select from app.cases c where c.id = case_id));
alter table app.staff_roles     enable row level security; alter table app.staff_roles     force row level security;
alter table app.clocks          enable row level security; alter table app.clocks          force row level security;
alter table app.velocity_rules  enable row level security; alter table app.velocity_rules  force row level security;
alter table app.velocity_counts enable row level security; alter table app.velocity_counts force row level security;
alter table app.cases           enable row level security; alter table app.cases           force row level security;
alter table app.reports         enable row level security; alter table app.reports         force row level security;
create policy staff_roles_own on app.staff_roles for select to app_user using (account_id = (select app.me()));
create policy clocks_known    on app.clocks      for select to app_user using (from_day <= current_date + 1);
create policy reports_own     on app.reports     for select to app_user using (reporter_id = (select app.me()));
-- A case holds no private text. What was written in a report is read only through app.case_file(), which leaves an audit row.
create policy cases_staff     on app.cases       for select to app_user
  using ((not sealed and (select app.has_role('reviewer', 'senior'))) or (sealed and (select app.has_role('child_safety'))));
do $$ declare t text; begin
  foreach t in array array['staff_roles', 'clocks', 'velocity_rules', 'velocity_counts', 'cases', 'reports', 'case_alerts'] loop
    execute format('create policy %I on app.%I for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()))', t || '_program', t);
    execute format('create policy %I on app.%I for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null)', t || '_worker', t);
  end loop;
end $$;
grant select on app.staff_roles, app.clocks, app.cases, app.case_alerts to app_user;
grant select (id, receipt, reporter_id, category, created_at) on app.reports to app_user;
grant select on app.staff_roles, app.clocks, app.velocity_rules, app.cases, app.reports to app_worker;
grant select, delete on app.velocity_counts to app_worker;
grant select, insert on app.case_alerts to app_worker;
