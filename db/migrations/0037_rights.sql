-- VD phase 7 · Safety, part 3: copyright claims and orders, the creator's declaration, the AI label and the rating.
create table app.claims (
  id             uuid primary key default uuidv7(),
  receipt        text not null unique check (receipt ~ '^R[0-9A-HJKMNP-TV-Z]{16}$'),
  submission_key text not null check (submission_key ~ '^[A-Za-z0-9_-]{8,128}$'),
  body_hash      text not null check (body_hash ~ '^[0-9a-f]{64}$'),
  reporter_id    uuid references app.accounts (id),
  claimant       bytea not null,                                           -- name, address and mail, sealed by the API
  claimant_key   bytea not null,                                           -- a keyed hash of the mail, to count rejected claims
  work           text not null check (char_length(work) between 1 and 1000),
  proof          text not null check (char_length(proof) between 3 and 2000),
  hard           boolean not null default false,                           -- 3 rejected claims in 90 days: a senior looks first
  created_at     timestamptz not null default now(),
  unique nulls not distinct (reporter_id, submission_key)
);
create index claims_claimant_idx on app.claims (claimant_key);
-- One row per thing a claim names. Each has its own restriction, so two claims on one episode never lift each other.
create table app.claim_targets (
  id             uuid primary key default uuidv7(),
  claim_id       uuid not null references app.claims (id),
  target_kind    text not null check (target_kind in ('drama', 'episode')),
  target_id      uuid not null,
  case_id        uuid not null references app.cases (id),
  state          text not null default 'open' check (state in ('open', 'removed', 'rejected', 'withdrawn', 'returned')),
  restriction_id uuid unique references app.restrictions (id),
  return_at      timestamptz,                                              -- back on this day unless a court says no
  court_at       timestamptz,                                              -- an order arrived in time
  counter        bytea,                                                    -- the creator's name and address, sealed by the API
  counter_words  text check (char_length(counter_words) between 3 and 2000),
  countered_at   timestamptz,
  ended_at       timestamptz,
  unique (claim_id, target_kind, target_id),
  check (state <> 'removed' or (restriction_id is not null and return_at is not null))
);
create index claim_targets_case_idx on app.claim_targets (case_id);
create index claim_targets_return_idx on app.claim_targets (return_at) where state = 'removed' and court_at is null;
create index claim_targets_target_idx on app.claim_targets (target_id) where state = 'removed';

-- p: receipt, key, hash, kind, ids, work, proof, viewer. outcome: filed, replayed, conflict, unknown, limited.
create function app.file_claim(p jsonb, p_claimant bytea, p_claimant_key bytea, p_keys jsonb, out outcome text, out receipt text, out due timestamptz, out wait integer)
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

-- What both sides may read: how far it is and what the creator answered, never a name, a mail or an address.
create function app.claim_state(p_receipt text, out work text, out "createdAt" timestamptz, out targets jsonb) returns setof record
language sql stable security definer set search_path = '' as $$
  select c.work, c.created_at, (select jsonb_agg(jsonb_build_object('kind', t.target_kind, 'id', t.target_id,
      'state', t.state, 'dueAt', k.due_at, 'returnAt', t.return_at, 'courtOrder', t.court_at is not null, 'counter', t.counter_words, 'counteredAt', t.countered_at) order by t.id)
    from app.claim_targets t join app.cases k on k.id = t.case_id where t.claim_id = c.id) from app.claims c where c.receipt = p_receipt $$;

-- What a decision does to the claims of its case: each gets a restriction of its own, or is rejected. True when there was one.
create function app.settle_claims(v app.cases, p_remove boolean) returns boolean language plpgsql set search_path = '' as $$
declare t app.claim_targets; v_any boolean := false;
begin
  for t in select * from app.claim_targets x where x.case_id = v.id and x.state = 'open' order by x.id for update loop
    v_any := true;
    if p_remove then update app.claim_targets set state = 'removed', return_at = now() + (app.clock('copyright_return')).decide_in,
      restriction_id = app.restrict(t.target_kind, t.target_id, 'removal', 'claim', v.category, v.id) where id = t.id;
    else update app.claim_targets set state = 'rejected', ended_at = now() where id = t.id; end if;
  end loop;
  return v_any;
end $$;
-- Ends one removed target: its own restriction goes, and the strike of its case with it.
create function app.end_claim(t app.claim_targets, p_state text, p_why text) returns void language plpgsql set search_path = '' as $$
begin
  update app.claim_targets set state = p_state, ended_at = now() where id = t.id;
  if t.restriction_id is null then return; end if;
  perform app.lift(t.restriction_id, p_why);
  if not exists (select from app.claim_targets x where x.case_id = t.case_id and x.state = 'removed') then
    perform app.void_strikes(t.case_id);
    update app.cases set state = 'closed', version = version + 1 where id = t.case_id and state = 'decided';
  end if;
end $$;
create function app.claim_withdraw(p_receipt text) returns boolean language plpgsql security definer set search_path = '' as $$
declare t app.claim_targets; v_any boolean := false;
begin
  for t in select x.* from app.claim_targets x join app.claims c on c.id = x.claim_id where c.receipt = p_receipt and x.state in ('open', 'removed') order by x.id for update of x loop
    v_any := true; perform app.end_claim(t, 'withdrawn', 'WITHDRAWN');
  end loop;
  return v_any;
end $$;
create function app.claim_counter(p_notice uuid, p_words text, p_contact bytea) returns uuid language plpgsql security definer set search_path = '' as $$
declare n app.notices; v_id uuid;
begin
  select * into n from app.notices where id = p_notice and owner_id = app.me();
  if n.id is null then raise exception 'no such notice' using errcode = 'TS001'; end if;
  update app.claim_targets set counter = p_contact, counter_words = p_words, countered_at = now()
    where restriction_id = n.restriction_id and state = 'removed' and countered_at is null returning id into v_id;
  if v_id is null then raise exception 'nothing to answer' using errcode = 'TS004'; end if;
  return v_id;
end $$;
create function app.can_counter(p_restriction uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from app.claim_targets t join app.restrictions r on r.id = t.restriction_id
    where r.id = p_restriction and r.owner_id = app.me() and t.state = 'removed' and t.countered_at is null) $$;
-- The worker, once a minute: what was removed 21 days ago comes back, each target once, whichever worker takes it.
create function app.return_claims(p_now timestamptz) returns integer language plpgsql security definer set search_path = '' as $$
declare t app.claim_targets; v_n integer := 0;
begin
  for t in select * from app.claim_targets x where x.state = 'removed' and x.court_at is null and x.return_at <= p_now
      order by x.return_at limit 200 for update skip locked loop
    perform app.end_claim(t, 'returned', 'RETURNED'); v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- An order of a court or an officer. The three hours run from the hour it arrived, whether or not it is complete; what is
-- missing is named, and a second entry fills it in. An order that comes while a claim waits keeps the work down.
create table app.legal_orders (
  case_id     uuid primary key references app.cases (id),
  received_at timestamptz not null,
  number      text check (char_length(number) between 1 and 200),
  officer     text check (char_length(officer) between 1 and 200),
  law         text check (char_length(law) between 1 and 200),
  links       text check (char_length(links) between 1 and 2000),
  entered_by  uuid not null references app.accounts (id),
  created_at  timestamptz not null default now()
);
create index legal_orders_by_idx on app.legal_orders (entered_by);
create function app.order_enter(p jsonb, out case_id uuid, out missing text[]) language plpgsql security definer set search_path = '' as $$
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

-- What the creator states before a release (VD-712): whose picture, story and music it is.
create table app.drama_rights (
  drama_id       uuid primary key references app.dramas (id) on delete cascade,
  owner_id       uuid not null references app.accounts (id),
  picture        text not null check (picture in ('own', 'licensed', 'unsure')),
  story          text not null check (story in ('own', 'licensed', 'unsure')),
  music          text not null check (music in ('own', 'licensed', 'library', 'none', 'unsure')),
  proof          text check (char_length(proof) between 3 and 2000),       -- the licence: its owner and staff read it
  real_person    boolean not null default false,                           -- the face or voice of a real person, made by AI
  person_consent boolean not null default false,
  edition        smallint not null default 1,                              -- which wording was answered
  declared_at    timestamptz not null default now()
);
create index drama_rights_owner_idx on app.drama_rights (owner_id);
create function app.guard_rights() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_drama uuid := case tg_table_name when 'dramas' then new.id else (to_jsonb(new) ->> 'drama_id')::uuid end;
begin
  if exists (select from app.drama_rights r where r.drama_id = v_drama and 'unsure' not in (r.picture, r.story, r.music)
    and (r.proof is not null or 'licensed' not in (r.picture, r.story, r.music)) and (r.person_consent or not r.real_person)) then return new; end if;
  if session_user = 'app_user' then raise exception 'state whose work this is' using errcode = 'TS007'; end if;
  return null;                                                             -- the worker's release round passes over this one
end $$;
create trigger guard_rights before update of state on app.dramas for each row
  when (session_user in ('app_user', 'app_worker') and old.state <> new.state and new.state in ('scheduled', 'published')) execute function app.guard_rights();
create trigger guard_rights before update of state on app.episodes for each row
  when (session_user in ('app_user', 'app_worker') and old.state <> new.state and new.state in ('scheduled', 'published')) execute function app.guard_rights();

-- The AI label goes on at any time. After release, or once staff set it, only staff take it off. A rating that staff raised
-- is the lowest one its creator may choose.
alter table app.dramas
  add column ai_locked    boolean not null default false,
  add column rating_floor text check (rating_floor in ('U', 'UA7', 'UA13', 'UA16'));
create function app.guard_label() returns trigger language plpgsql set search_path = '' as $$
declare v_steps text[] := array['U', 'UA7', 'UA13', 'UA16'];
begin
  if old.ai_made and new.ai_made is distinct from true and (old.ai_locked or old.published_at is not null) then
    raise exception 'only staff take the label off' using errcode = 'TS004'; end if;
  if old.rating_floor is not null and coalesce(array_position(v_steps, new.rating), 0) < array_position(v_steps, old.rating_floor) then
    raise exception 'staff set this rating' using errcode = 'TS004'; end if;
  return new;
end $$;
create trigger guard_label before update of ai_made, rating on app.dramas for each row
  when (current_user = 'app_user') execute function app.guard_label();
create function app.staff_label(p_drama uuid, p_ai boolean, p_reason text) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := app.owner_of('drama', p_drama);
begin
  if not app.has_role('reviewer', 'senior') or v_owner = app.me() then raise exception 'not allowed' using errcode = 'TS003'; end if;
  if v_owner is null then raise exception 'no such drama' using errcode = 'TS001'; end if;
  update app.dramas set ai_made = p_ai, ai_locked = p_ai where id = p_drama;
  insert into app.notices (owner_id, kind, rule, target_kind, target_id) values (v_owner, case when p_ai then 'labelled' else 'label_removed' end, 'unlabelled_ai', 'drama', p_drama);
  perform app.log_act('drama.label', null, p_drama, p_reason);
  return true;
end $$;
create function app.staff_rate(p_drama uuid, p_rating text, p_descriptors text[]) returns boolean language plpgsql security definer set search_path = '' as $$
declare v app.dramas; v_steps text[] := array['U', 'UA7', 'UA13', 'UA16'];
begin
  select * into v from app.dramas where id = p_drama for update;
  if not app.has_role('reviewer', 'senior') or v.owner_id = app.me() then raise exception 'not allowed' using errcode = 'TS003'; end if;
  if v.id is null then raise exception 'no such drama' using errcode = 'TS001'; end if;
  if array_position(v_steps, p_rating) < array_position(v_steps, v.rating) and not app.has_role('senior') then raise exception 'a senior lowers a rating' using errcode = 'TS003'; end if;
  update app.dramas set rating = p_rating, descriptors = p_descriptors, rating_floor = p_rating where id = p_drama;
  insert into app.notices (owner_id, kind, rule, target_kind, target_id, detail) values (v.owner_id, 'rated', 'age_rating', 'drama', p_drama, p_rating);
  perform app.log_act('drama.rate', null, p_drama, p_rating);
  return true;
end $$;

alter table app.claims        enable row level security; alter table app.claims        force row level security;
alter table app.claim_targets enable row level security; alter table app.claim_targets force row level security;
alter table app.legal_orders  enable row level security; alter table app.legal_orders  force row level security;
alter table app.drama_rights  enable row level security; alter table app.drama_rights  force row level security;
create policy rights_owner on app.drama_rights for all to app_user using (owner_id = (select app.me()))
  with check (owner_id = (select app.me()) and exists (select from app.dramas d where d.id = drama_id and d.owner_id = (select app.me())));
do $$ declare t text; f text; begin
  foreach t in array array['claims', 'claim_targets', 'legal_orders', 'drama_rights'] loop
    execute format('create policy %I on app.%I for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()))', t || '_program', t);
    execute format('create policy %I on app.%I for select to app_worker using ((select app.worker_id()) is not null)', t || '_worker', t);
    execute format('grant select on app.%I to app_worker', t);
  end loop;
  foreach f in array array['app.file_claim(jsonb, bytea, bytea, jsonb)', 'app.claim_state(text)', 'app.claim_withdraw(text)', 'app.claim_counter(uuid, text, bytea)', 'app.can_counter(uuid)',
      'app.order_enter(jsonb)', 'app.staff_label(uuid, boolean, text)', 'app.staff_rate(uuid, text, text[])'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
end $$;
revoke all on function app.settle_claims(app.cases, boolean), app.end_claim(app.claim_targets, text, text), app.return_claims(timestamptz), app.guard_rights(), app.guard_label() from public;
grant execute on function app.return_claims(timestamptz) to app_worker;
grant select, insert (drama_id, owner_id, picture, story, music, proof, real_person, person_consent),
  update (picture, story, music, proof, real_person, person_consent, declared_at) on app.drama_rights to app_user;
