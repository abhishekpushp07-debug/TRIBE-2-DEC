-- VD phase 7 · Safety, part 1: staff, legal clocks, limits, cases and reports.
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

-- Staff have a login of their own: a name, a password and a code from an authenticator app. It is tied to the person's own
-- account in the app, so one person has one staff identity and never judges their own things.
create table app.staff_members (
  account_id    uuid primary key references app.accounts (id),
  name          text not null unique check (name ~ '^[a-z][a-z0-9.]{2,39}$'),
  invite_hash   bytea unique,                                              -- SHA-256 of the one-time invitation
  invite_ends   timestamptz,
  password_hash text check (password_hash like '$argon2id$%'),
  totp          bytea,                                                     -- sealed by the API, which holds the key
  last_step     bigint not null default 0,                                 -- a code works once
  failed        smallint not null default 0,
  locked_until  timestamptz,
  created_at    timestamptz not null default now()
);
create table app.staff_sessions (
  id         uuid primary key default uuidv7(),
  account_id uuid not null references app.staff_members (account_id),
  token_hash bytea not null unique,
  created_at timestamptz not null default now(),
  seen_at    timestamptz not null default now(),
  ended_at   timestamptz
);
create index staff_sessions_account_idx on app.staff_sessions (account_id);
-- One admin asks, another gives. A role lasts 90 days at most, and nobody touches their own.
create table app.staff_roles (
  id          uuid primary key default uuidv7(),
  account_id  uuid not null references app.staff_members (account_id),
  role        text not null check (role in ('reviewer', 'senior', 'child_safety', 'admin')),
  days        smallint not null check (days between 1 and 90),
  asked_by    uuid references app.accounts (id),                           -- null only for the first two admins (an operator command)
  approved_by uuid references app.accounts (id),
  asked_at    timestamptz not null default now(),
  starts_at   timestamptz,
  ends_at     timestamptz,
  ended_at    timestamptz,
  ended_by    uuid references app.accounts (id),
  check (asked_by <> account_id and approved_by <> account_id and approved_by <> asked_by and ended_by <> account_id),
  check (role = 'admin' or (asked_by is not null and (starts_at is null or approved_by is not null))),
  check ((starts_at is null) = (ends_at is null) and ends_at > starts_at and ends_at <= starts_at + interval '90 days')
);
create index staff_roles_account_idx on app.staff_roles (account_id, role);
create index staff_roles_asked_idx on app.staff_roles (asked_by);
create index staff_roles_approved_idx on app.staff_roles (approved_by);
create index staff_roles_ended_idx on app.staff_roles (ended_by);

create function app.staff_session() returns uuid language sql stable set search_path = '' as $$
  select nullif(current_setting('try.staff_session', true), '')::uuid $$;
-- A role counts only inside a live staff session: 30 minutes without use end it, 12 hours at most.
create function app.has_role(variadic p_roles text[]) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from app.staff_roles r join app.staff_sessions s on s.account_id = r.account_id
    where s.id = app.staff_session() and r.account_id = app.me() and r.role = any (p_roles)
      and s.ended_at is null and s.created_at > now() - interval '12 hours' and s.seen_at > now() - interval '30 minutes'
      and r.ended_at is null and now() >= r.starts_at and now() < r.ends_at) $$;

-- The staff log: who, what, when, on which case or thing, and why. Only ids and codes fit in it, never a text, a number or a
-- token. It lives in monthly parts for one year; a mistake is corrected by a new row that names the old one.
create table app.staff_log (
  id       uuid not null default uuidv7(),
  at       timestamptz not null default now(),
  staff_id uuid not null,
  act      text not null check (act ~ '^[a-z][a-z_]{1,29}[.][a-z_]{2,29}$'),
  case_id  uuid,
  subject  uuid,
  reason   text not null check (reason ~ '^[A-Za-z][A-Za-z0-9_+]{1,60}$'),
  refused  boolean not null default false,
  primary key (id, at),
  check (case_id is not null or subject is not null)
) partition by range (at);
create index staff_log_case_idx on app.staff_log (case_id, at);
create index staff_log_staff_idx on app.staff_log (staff_id, at);
create index staff_log_subject_idx on app.staff_log (subject, at);
create table app.staff_log_rest partition of app.staff_log default;        -- a missing part never stops an act
create function app.staff_log_parts() returns void language plpgsql security definer set search_path = '' as $$
declare v date; v_name text; v_old record;
begin
  for i in 0..2 loop
    v := (date_trunc('month', now() at time zone 'UTC') + make_interval(months => i))::date;
    v_name := 'staff_log_' || to_char(v, 'YYYY_MM');
    if to_regclass('app.' || v_name) is null then
      execute format('create table app.%I partition of app.staff_log for values from (%L) to (%L)', v_name, v || ' 00:00+00', (v + interval '1 month')::date || ' 00:00+00');
      execute format('alter table app.%I enable row level security', v_name);
      execute format('alter table app.%I force row level security', v_name);
      execute format('create policy %I on app.%I for select to app_worker using ((select app.worker_id()) is not null)', v_name || '_worker', v_name);
    end if;
  end loop;
  for v_old in select c.relname from pg_catalog.pg_class c where c.relnamespace = 'app'::regnamespace and c.relname ~ '^staff_log_[0-9]{4}_[0-9]{2}$'
      and to_date(right(c.relname, 7), 'YYYY_MM') < now() - interval '13 months' loop
    execute format('drop table app.%I', v_old.relname);
  end loop;
end $$;
select app.staff_log_parts();
create function app.log_act(p_act text, p_case uuid, p_subject uuid, p_reason text) returns void language sql set search_path = '' as $$
  insert into app.staff_log (staff_id, act, case_id, subject, reason) values (app.me(), p_act, p_case, p_subject, p_reason) $$;
-- A refusal is written after the refused act was rolled back, so it is a call of its own.
create function app.staff_refused(p_subject uuid, p_reason text) returns void language sql security definer set search_path = '' as $$
  insert into app.staff_log (staff_id, act, subject, reason, refused)
    select m.account_id, 'staff.refused', coalesce(p_subject, m.account_id), p_reason, true from app.staff_members m where m.account_id = app.me() $$;

-- Signing in. The API compares the password and the code; these functions hold the rows, the lock and the session.
create function app.staff_door(p_name text) returns table (account_id uuid, password_hash text, totp bytea, last_step bigint, locked boolean)
language sql stable security definer set search_path = '' as $$
  select m.account_id, m.password_hash, m.totp, m.last_step, coalesce(m.locked_until > now(), false) from app.staff_members m
   where m.name = p_name and m.password_hash is not null $$;
-- in: the session exists. no: wrong. locked: this try locked the name (told once, to the log).
create function app.staff_try(p_account uuid, p_ok boolean, p_step bigint, p_token bytea) returns text language plpgsql security definer set search_path = '' as $$
declare m app.staff_members;
begin
  select * into m from app.staff_members where account_id = p_account for update;
  if m.locked_until > now() then return 'no'; end if;
  if p_ok and p_step > m.last_step then
    update app.staff_members set failed = 0, locked_until = null, last_step = p_step where account_id = p_account;
    insert into app.staff_sessions (account_id, token_hash) values (p_account, p_token);
    insert into app.staff_log (staff_id, act, subject, reason) values (p_account, 'staff.login', p_account, 'login');
    return 'in';
  end if;
  update app.staff_members set failed = case when m.failed >= 4 then 0 else m.failed + 1 end,
    locked_until = case when m.failed >= 4 then now() + interval '15 minutes' end where account_id = p_account;
  return case when m.failed >= 4 then 'locked' else 'no' end;
end $$;
-- Whose live session is it? Each use counts as a sign of life. The epoch lets the API bind the account as the actor.
create function app.staff_whois(p_token bytea) returns table (session_id uuid, account_id uuid, epoch bigint) language plpgsql security definer set search_path = '' as $$
begin
  update app.staff_sessions s set seen_at = now() where s.token_hash = p_token and s.ended_at is null
     and s.created_at > now() - interval '12 hours' and s.seen_at > now() - interval '30 minutes' returning s.id, s.account_id into session_id, account_id;
  if session_id is null then return; end if;
  perform set_config('try.staff_door', 'on', true);
  select e.epoch into epoch from app.session_epochs e where e.actor_id = staff_whois.account_id;
  perform set_config('try.staff_door', '', true);
  return next;
end $$;
create function app.staff_out() returns boolean language sql security definer set search_path = '' as $$
  update app.staff_sessions set ended_at = now() where id = app.staff_session() and account_id = app.me() returning true $$;

create function app.staff_invite(p_account uuid, p_name text, p_invite bytea) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_role('admin') or p_account = app.me() then raise exception 'another admin does this' using errcode = 'TS003'; end if;
  if not exists (select from app.accounts where id = p_account) then raise exception 'no such account' using errcode = 'TS001'; end if;
  insert into app.staff_members (account_id, name, invite_hash, invite_ends) values (p_account, p_name, p_invite, now() + interval '24 hours')
    on conflict (account_id) do update set invite_hash = excluded.invite_hash, invite_ends = excluded.invite_ends;
  perform app.log_act('member.invite', null, p_account, 'invite');
  return true;
exception when unique_violation then raise exception 'this name is taken' using errcode = 'TS004';
end $$;
-- Only the person the invitation names can use it, from their own session in the app. It ends every older staff session.
create function app.staff_enrol(p_invite bytea, p_password text, p_totp bytea) returns text language plpgsql security definer set search_path = '' as $$
declare v_name text;
begin
  update app.staff_members set invite_hash = null, invite_ends = null, password_hash = p_password, totp = p_totp, last_step = 0, failed = 0, locked_until = null
   where account_id = app.me() and invite_hash = p_invite and invite_ends > now() returning name into v_name;
  if v_name is null then raise exception 'no such invitation' using errcode = 'TS001'; end if;
  update app.staff_sessions set ended_at = now() where account_id = app.me() and ended_at is null;
  perform app.log_act('member.enrol', null, app.me(), 'enrol');
  return v_name;
end $$;
create function app.staff_end_sessions(p_account uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_role('admin') then raise exception 'admins only' using errcode = 'TS003'; end if;
  if not exists (select from app.staff_members where account_id = p_account) then raise exception 'no such member' using errcode = 'TS001'; end if;
  update app.staff_sessions set ended_at = now() where account_id = p_account and ended_at is null;
  perform app.log_act('member.sessions_end', null, p_account, 'sessions');
  return true;
end $$;
create function app.role_ask(p_account uuid, p_role text, p_days integer) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not app.has_role('admin') or p_account = app.me() then raise exception 'another admin does this' using errcode = 'TS003'; end if;
  if not exists (select from app.staff_members where account_id = p_account) then raise exception 'no such member' using errcode = 'TS001'; end if;
  insert into app.staff_roles (account_id, role, days, asked_by) values (p_account, p_role, p_days, app.me()) returning id into v_id;
  perform app.log_act('role.ask', null, p_account, p_role);
  return v_id;
end $$;
create function app.role_change(p_id uuid, p_give boolean) returns boolean language plpgsql security definer set search_path = '' as $$
declare r app.staff_roles;
begin
  if not app.has_role('admin') then raise exception 'admins only' using errcode = 'TS003'; end if;
  select * into r from app.staff_roles where id = p_id for update;
  if r.id is null then raise exception 'no such role' using errcode = 'TS001'; end if;
  if r.account_id = app.me() or (p_give and r.asked_by = app.me()) then raise exception 'another admin does this' using errcode = 'TS003'; end if;
  if r.ended_at is not null or (p_give and r.starts_at is not null) then raise exception 'already done' using errcode = 'TS004'; end if;
  if p_give then update app.staff_roles set approved_by = app.me(), starts_at = now(), ends_at = now() + make_interval(days => days) where id = p_id;
  else update app.staff_roles set ended_at = now(), ended_by = app.me() where id = p_id; end if;
  perform app.log_act(case when p_give then 'role.give' else 'role.end' end, null, r.account_id, r.role);
  return true;
end $$;
create function app.role_list() returns table (id uuid, "accountId" uuid, name text, role text, days smallint, "startsAt" timestamptz, "endsAt" timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.has_role('admin') then raise exception 'admins only' using errcode = 'TS003'; end if;
  return query select r.id, r.account_id, m.name, r.role, r.days, r.starts_at, r.ends_at from app.staff_roles r join app.staff_members m using (account_id)
    where r.ended_at is null and (r.ends_at is null or r.ends_at > now()) order by r.asked_at desc limit 500;
end $$;
-- The first two admins, by one operator command that works while there is no staff at all.
create function app.first_admins(p_a uuid, p_a_name text, p_a_invite bytea, p_b uuid, p_b_name text, p_b_invite bytea) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  lock table app.staff_members in exclusive mode;
  if exists (select from app.staff_members) then raise exception 'there is staff already' using errcode = 'TS004'; end if;
  insert into app.staff_members (account_id, name, invite_hash, invite_ends)
    values (p_a, p_a_name, p_a_invite, now() + interval '24 hours'), (p_b, p_b_name, p_b_invite, now() + interval '24 hours');
  insert into app.staff_roles (account_id, role, days, starts_at, ends_at)
    select a, 'admin', 90, now(), now() + interval '90 days' from unnest(array[p_a, p_b]) a;
  insert into app.staff_log (staff_id, act, subject, reason) select a, 'role.first', a, 'admin' from unnest(array[p_a, p_b]) a;
  return true;
end $$;
-- app.me() is the one epoch row a role can see, so this second way in opens inside app.staff_whois() alone.
create policy epochs_staff on app.session_epochs for select to owner_migrator
  using (app.by_program() and current_setting('try.staff_door', true) = 'on');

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
  ('underage',         '36 hours', 3, true,  false, true,  'an account holder under 18: posting stops until a person has decided'),
  ('channel_end',      '7 days',   4, false, false, false, 'our own rule: the third strike within 90 days'),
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
-- One person files at most 20 reports a day. Behind one address sit thousands, so that limit only stops a machine.
insert into app.velocity_rules (action, scope, every, most) values
  ('hide_first', 'viewer', '1 day', 3), ('hide_first', 'address', '1 hour', 10),
  ('takedown', 'staff', '1 hour', 20),
  ('export', 'viewer', '1 day', 3), ('claim', 'viewer', '1 day', 20), ('claim', 'address', '1 day', 200),
  ('report', 'viewer', '1 day', 20), ('report', 'address', '1 hour', 3000),
  -- For the other lanes' doors. Behind one address: ten thousand people in an hour, and still not a machine.
  ('sign_up', 'device', '1 day', 3), ('sign_up', 'address', '1 hour', 10000), ('sign_in', 'device', '1 hour', 20), ('sign_in', 'address', '1 hour', 10000),
  ('comment', 'viewer', '1 hour', 60), ('comment', 'address', '1 hour', 20000), ('like', 'viewer', '1 hour', 600), ('like', 'address', '1 hour', 100000),
  ('follow', 'viewer', '1 hour', 200), ('follow', 'address', '1 hour', 50000), ('view', 'viewer', '1 hour', 1200), ('view', 'address', '1 hour', 300000);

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

-- One open case per target, and per exact file where the target is an episode. Later reports join it: a graver one tightens
-- its clock, none ever loosens it.
create table app.cases (
  id             uuid primary key default uuidv7(),
  target_kind    text not null check (target_kind in ('drama', 'episode', 'channel', 'comment', 'account', 'service')),
  target_id      uuid not null,
  media_id       uuid,                                                     -- the file that was live then
  seen           text,                                                     -- the title or words that were reported, kept 180 days after the decision
  category       text not null,
  clock_version  integer not null,
  rank           smallint not null,
  sealed         boolean not null,
  state          text not null default 'open' check (state in ('open', 'acknowledged', 'decided', 'appealed', 'closed')),
  owner_id       uuid references app.accounts (id),                        -- the staff member who looks at it
  version        integer not null default 1,
  reports        integer not null default 1,                               -- people, counted once a minute by the worker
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
  second_by      uuid references app.accounts (id),                        -- asked for a second person's yes: the 21st removal in an hour
  hide_at        timestamptz,                                              -- a new child-safety report on a cleared file: hidden then, unless a second reviewer looks
  foreign key (category, clock_version) references app.clocks (category, version),
  check (state = 'open' or acknowledged_at is not null)
);
create unique index cases_one_open_idx on app.cases (target_kind, target_id, media_id) nulls not distinct where state in ('open', 'acknowledged');
create index cases_hide_idx on app.cases (hide_at) where hide_at is not null;
create index cases_target_idx on app.cases (target_kind, target_id);
create index cases_due_idx on app.cases (sealed desc, due_at, id) where state in ('open', 'acknowledged', 'appealed');
create index cases_clock_idx on app.cases (category, clock_version);
create index cases_owner_idx on app.cases (owner_id);
create index cases_decided_idx on app.cases (decided_by);
create index cases_second_idx on app.cases (second_by);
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
  kind    text not null check (kind in ('unowned', 'acknowledge', 'half', 'three_quarters', 'last', 'late', 'appeal', 'return', 'second')),
  n       smallint not null default 0,                                     -- the same call again, until somebody takes the case
  at      timestamptz not null default now(),
  primary key (case_id, kind, n)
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
  media_id       uuid,
  part           text check (part in ('video', 'sound', 'caption', 'cover', 'text')),
  at_second      integer check (at_second between 0 and 36000),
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

-- The words of a thing as they stand now. Comments arrive with their own table later.
create function app.words_of(p_kind text, p_id uuid) returns text language plpgsql stable set search_path = '' as $$
declare v text;
begin
  case p_kind
    when 'drama' then select concat_ws(E'\n', title, synopsis) into v from app.dramas where id = p_id;
    when 'episode' then select title into v from app.episodes where id = p_id;
    when 'channel' then select concat_ws(E'\n', name, bio) into v from app.channels where id = p_id;
    when 'comment' then
      if to_regclass('app.comments') is not null then execute 'select body from app.comments where id = $1' into v using p_id; end if;
    else null;
  end case;
  return v;
end $$;
revoke all on function app.words_of(text, uuid) from public;
create function app.join_case(p_kind text, p_id uuid, p_clock app.clocks) returns uuid language plpgsql set search_path = '' as $$
declare v_id uuid; v_media uuid := (select e.media_id from app.episodes e where p_kind = 'episode' and e.id = p_id);
begin
  -- A case that is as grave already needs no change, so a thousand reports a second never wait for one row.
  select c.id into v_id from app.cases c where c.target_kind = p_kind and c.target_id = p_id and c.media_id is not distinct from v_media
    and c.state in ('open', 'acknowledged') and c.rank <= p_clock.rank and c.due_at <= now() + p_clock.decide_in;
  if v_id is not null then return v_id; end if;
  insert into app.cases as c (target_kind, target_id, media_id, seen, category, clock_version, rank, sealed, outside, acknowledge_by, due_at)
    values (p_kind, p_id, v_media, app.words_of(p_kind, p_id), p_clock.category, p_clock.version, p_clock.rank, p_clock.sealed,
      case when p_clock.sealed then 'to_assess' end, now() + p_clock.acknowledge_in, now() + p_clock.decide_in)
  on conflict (target_kind, target_id, media_id) where state in ('open', 'acknowledged') do update set
    acknowledge_by = least(c.acknowledge_by, excluded.acknowledge_by), due_at = least(c.due_at, excluded.due_at),
    category = case when excluded.rank < c.rank then excluded.category else c.category end,
    clock_version = case when excluded.rank < c.rank then excluded.clock_version else c.clock_version end,
    rank = least(c.rank, excluded.rank), sealed = c.sealed or excluded.sealed, outside = coalesce(c.outside, excluded.outside),
    -- A graver report makes an older view of the case stale; a case that becomes sealed leaves its ordinary reviewer.
    version = c.version + (excluded.rank < c.rank)::integer,
    owner_id = case when excluded.sealed and not c.sealed then null else c.owner_id end
  returning id into v_id;
  return v_id;
end $$;
revoke all on function app.join_case(text, uuid, app.clocks) from public;

-- p: receipt, key, hash, kind, id, category, text, second, part, viewer. outcome: filed, replayed, conflict, category, unknown, limited.
create function app.file_report(p jsonb, p_contact bytea, p_keys jsonb, out outcome text, out receipt text, out due timestamptz, out wait integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_me uuid := app.me(); v_id uuid := uuidv7(); v_kind text := p ->> 'kind'; v_target uuid := (p ->> 'id')::uuid;
  v_clock app.clocks := app.clock(p ->> 'category'); v_old app.reports; v_case uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(concat(v_me, ':', p ->> 'key'), 0));   -- the same send twice at once
  select * into v_old from app.reports r where r.submission_key = p ->> 'key' and r.reporter_id is not distinct from v_me;
  if v_old.id is not null then
    select c.due_at into due from app.cases c where c.id = v_old.case_id;
    receipt := v_old.receipt; outcome := case when v_old.body_hash = p ->> 'hash' then 'replayed' else 'conflict' end; return;
  end if;
  if v_clock.open_to_all is not true then outcome := 'category'; return; end if;
  if v_kind = 'service' then v_target := v_id; end if;                    -- about the service itself: a case of its own
  if not app.reportable(v_kind, v_target) then outcome := 'unknown'; return; end if;
  wait := app.velocity('report', p_keys);
  if wait > 0 then outcome := 'limited'; return; end if;
  v_case := app.join_case(v_kind, v_target, v_clock);
  insert into app.reports (id, receipt, submission_key, body_hash, reporter_id, viewer_id, case_id, target_kind, target_id, media_id, part, at_second, category, text, contact)
    select v_id, p ->> 'receipt', p ->> 'key', p ->> 'hash', v_me, case when v_me is null then (p ->> 'viewer')::uuid end, v_case, v_kind, v_target,
      c.media_id, p ->> 'part', (p ->> 'second')::integer, v_clock.category, coalesce(p ->> 'text', ''), p_contact from app.cases c where c.id = v_case;
  if v_clock.hide_first then perform app.hide_first(v_case, v_clock.category, p_keys); end if;  -- 0036
  outcome := 'filed'; receipt := p ->> 'receipt'; select c.due_at into due from app.cases c where c.id = v_case;
end $$;
-- What a reporter may know: how far it is, how it ended, until when. Never who looked, never whose thing it was.
create function app.report_state(p_receipt text) returns table (state text, result text, "dueAt" timestamptz) language sql stable security definer set search_path = '' as $$
  select case c.state when 'open' then 'received' when 'acknowledged' then 'in_review' else 'decided' end,
      case c.decision when 'remove' then 'removed' when 'label_ai' then 'labelled' when 'answered' then 'answered' when 'no_breach' then 'kept' end, c.due_at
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
  perform app.log_act('case.claim', v.id, null, v.category);
  return v.version + 1;
end $$;
create function app.case_outside(p_case uuid, p_version integer, p_state text) returns integer language plpgsql security definer set search_path = '' as $$
declare v app.cases := app.staff_case(p_case, p_version);
begin
  if v.outside is null or v.outside = 'filed' then raise exception 'nothing to file' using errcode = 'TS004'; end if;
  update app.cases set outside = p_state, version = version + 1, outside_at = case when p_state = 'filed' then now() end,
    outside_by = case when p_state = 'filed' then app.me() end where id = v.id;
  perform app.log_act('case.outside', v.id, null, p_state);
  return v.version + 1;
end $$;
create function app.case_open(p_kind text, p_id uuid, p_category text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_clock app.clocks := app.clock(p_category); v_case uuid;
begin
  if not app.has_role('reviewer', 'senior', 'child_safety') then raise exception 'not staff' using errcode = 'TS003'; end if;
  if v_clock.category is null or app.owner_of(p_kind, p_id) is null then raise exception 'no such target' using errcode = 'TS001'; end if;
  v_case := app.join_case(p_kind, p_id, v_clock);
  perform app.log_act('case.open', v_case, p_id, p_category);
  return v_case;
end $$;
-- The only way to the words of a report: it writes who read them. contact stays sealed; the API holds the key.
create function app.case_file(p_case uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  select to_jsonb(c) || jsonb_build_object('reports', coalesce((select jsonb_agg(jsonb_build_object('receipt', r.receipt, 'category', r.category, 'text', r.text,
      'contact', encode(r.contact, 'base64'), 'member', r.reporter_id is not null, 'mediaId', r.media_id, 'part', r.part, 'second', r.at_second, 'createdAt', r.created_at) order by r.created_at desc)
      from (select * from app.reports x where x.case_id = c.id order by x.created_at desc limit 200) r), '[]'),
      'appeals', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'text', a.text, 'outcome', a.outcome, 'createdAt', a.created_at) order by a.created_at)
      from app.appeals a where a.case_id = c.id), '[]'),                                         -- 0036
      'claims', coalesce((select jsonb_agg(jsonb_build_object('receipt', x.receipt, 'work', x.work, 'proof', x.proof, 'claimant', encode(x.claimant, 'base64'),
      'state', t.state, 'counter', t.counter_words, 'hard', x.hard, 'createdAt', x.created_at) order by x.created_at)
      from app.claim_targets t join app.claims x on x.id = t.claim_id where t.case_id = c.id), '[]'),     -- 0037
      'matches', coalesce((select jsonb_agg(jsonb_build_object('media', x.media_id, 'other', f.media_id, 'at', x.at_second, 'otherAt', x.other_second,
      'seconds', x.seconds, 'change', x.change, 'blocked', x.blocked)) from app.print_matches x join app.restrictions r on r.id = x.restriction_id
      join app.fingerprints f on f.seq = x.other_id where r.case_id = c.id), '[]'),
      'order', (select to_jsonb(o) - 'entered_by' from app.legal_orders o where o.case_id = c.id)) into v
    from app.cases c where c.id = p_case and case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end;
  if v is null then raise exception 'no such case' using errcode = 'TS001'; end if;
  perform app.log_act('case.read', p_case, null, v ->> 'category');
  return v;
end $$;
do $$ declare f text; begin
  foreach f in array array['app.has_role(text[])', 'app.staff_refused(uuid, text)', 'app.staff_door(text)', 'app.staff_try(uuid, boolean, bigint, bytea)', 'app.staff_whois(bytea)',
      'app.staff_out()', 'app.staff_invite(uuid, text, bytea)', 'app.staff_enrol(bytea, text, bytea)', 'app.staff_end_sessions(uuid)', 'app.role_ask(uuid, text, integer)',
      'app.role_change(uuid, boolean)', 'app.role_list()', 'app.case_claim(uuid, integer)', 'app.case_outside(uuid, integer, text)', 'app.case_open(text, uuid, text)', 'app.case_file(uuid)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
end $$;
revoke all on function app.staff_session(), app.staff_log_parts(), app.log_act(text, uuid, uuid, text), app.first_admins(uuid, text, bytea, uuid, text, bytea) from public;
grant execute on function app.staff_session() to app_user;
grant execute on function app.staff_log_parts(), app.first_admins(uuid, text, bytea, uuid, text, bytea) to app_worker;

alter table app.case_alerts     enable row level security; alter table app.case_alerts     force row level security;
create policy case_alerts_staff on app.case_alerts for select to app_user using (exists (select from app.cases c where c.id = case_id));
alter table app.staff_members   enable row level security; alter table app.staff_members   force row level security;
alter table app.staff_sessions  enable row level security; alter table app.staff_sessions  force row level security;
alter table app.staff_roles     enable row level security; alter table app.staff_roles     force row level security;
alter table app.staff_log       enable row level security; alter table app.staff_log       force row level security;
alter table app.staff_log_rest  enable row level security; alter table app.staff_log_rest  force row level security;
alter table app.clocks          enable row level security; alter table app.clocks          force row level security;
alter table app.velocity_rules  enable row level security; alter table app.velocity_rules  force row level security;
alter table app.velocity_counts enable row level security; alter table app.velocity_counts force row level security;
alter table app.cases           enable row level security; alter table app.cases           force row level security;
alter table app.reports         enable row level security; alter table app.reports         force row level security;
create policy staff_log_rest_worker on app.staff_log_rest for select to app_worker using ((select app.worker_id()) is not null);
create policy clocks_known    on app.clocks      for select to app_user using (from_day <= current_date + 1);
create policy reports_own     on app.reports     for select to app_user using (reporter_id = (select app.me()));
-- A case holds no private text. What was written in a report is read only through app.case_file(), which leaves a line in the staff log.
create policy cases_staff     on app.cases       for select to app_user
  using ((not sealed and (select app.has_role('reviewer', 'senior'))) or (sealed and (select app.has_role('child_safety'))));
do $$ declare t text; begin
  foreach t in array array['staff_members', 'staff_sessions', 'staff_roles', 'staff_log', 'clocks', 'velocity_rules', 'velocity_counts', 'cases', 'reports', 'case_alerts'] loop
    execute format('create policy %I on app.%I for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()))', t || '_program', t);
    execute format('create policy %I on app.%I for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null)', t || '_worker', t);
  end loop;
end $$;
grant select on app.clocks, app.case_alerts to app_user;
grant select (id, target_kind, target_id, media_id, category, rank, sealed, state, owner_id, version, reports, opened_at, acknowledge_by, due_at, acknowledged_at, decided_at,
  decision, in_time, outside, outside_at, outside_by) on app.cases to app_user;                -- seen only through app.case_file()
grant select (id, receipt, reporter_id, category, created_at) on app.reports to app_user;
grant select on app.clocks, app.velocity_rules, app.cases, app.reports to app_worker;
grant update (reports, state) on app.cases to app_worker;
grant select, delete on app.velocity_counts to app_worker;
grant select, insert on app.case_alerts to app_worker;
select app.make_append_only('app.staff_log');
