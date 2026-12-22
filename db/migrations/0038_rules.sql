-- VD phase 7 · Safety, part 4: the rules in numbered editions, who accepted which, the three-month reminder, and consents.
create function app.never_changes() returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'this row is kept as it was written' using errcode = 'TS004';
end $$;

-- An edition is written once, in both languages together. The highest one of a scope counts.
create table app.rule_editions (
  scope        text not null check (scope in ('community', 'creator', 'privacy')),
  edition      integer not null check (edition > 0),
  locale       text not null check (locale in ('en', 'hi')),
  body         text not null check (char_length(body) between 1 and 100000),
  digest       text not null generated always as (encode(sha256(body::bytea), 'hex')) stored,
  published_by uuid references app.accounts (id),
  published_at timestamptz not null default now(),
  primary key (scope, edition, locale)
);
create index rule_editions_by_idx on app.rule_editions (published_by);
create trigger rule_editions_kept before update or delete on app.rule_editions for each row execute function app.never_changes();
create function app.rules_now(p_scope text) returns table (scope text, edition integer, locale text, body text, digest text, published_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.scope, r.edition, r.locale, r.body, r.digest, r.published_at from app.rule_editions r
    where r.scope = p_scope and r.edition = (select max(x.edition) from app.rule_editions x where x.scope = p_scope) order by r.locale $$;
create function app.rules_publish(p_scope text, p_en text, p_hi text) returns integer language plpgsql security definer set search_path = '' as $$
declare v_n integer;
begin
  if not app.has_role('admin') then raise exception 'not an admin' using errcode = 'TS003'; end if;
  perform pg_advisory_xact_lock(hashtextextended('rules:' || p_scope, 0));
  v_n := 1 + coalesce((select max(r.edition) from app.rule_editions r where r.scope = p_scope), 0);
  insert into app.rule_editions (scope, edition, locale, body, published_by) values (p_scope, v_n, 'en', p_en, app.me()), (p_scope, v_n, 'hi', p_hi, app.me());
  perform app.log_act('rules.publish', null, app.me(), p_scope || '_' || v_n);
  return v_n;
end $$;

-- One row per person and edition, with the first time. Accepting never counts for a later edition.
create table app.rule_acceptances (
  account_id  uuid not null references app.accounts (id),
  scope       text not null,
  edition     integer not null,
  locale      text not null,                                               -- the language that was read
  digest      text not null,
  accepted_at timestamptz not null default now(),
  primary key (account_id, scope, edition),
  foreign key (scope, edition, locale) references app.rule_editions (scope, edition, locale)
);
create index rule_acceptances_edition_idx on app.rule_acceptances (scope, edition, locale);
create function app.accept_rules(p_scope text, p_edition integer, p_digest text) returns boolean language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  select * into r from app.rules_now(p_scope) x where x.edition = p_edition order by x.digest = p_digest desc limit 1;
  if r.edition is null then raise exception 'not the current edition' using errcode = 'TS002'; end if;
  if r.digest is distinct from p_digest then raise exception 'not that text' using errcode = 'TS011'; end if;
  insert into app.rule_acceptances (account_id, scope, edition, locale, digest) values (app.me(), p_scope, p_edition, r.locale, r.digest) on conflict do nothing;
  return true;
end $$;
-- Which rules the caller still has to accept. Before the first edition of a scope there is nothing to accept.
create function app.rules_open() returns text[] language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(n.scope order by n.scope), '{}') from (select r.scope, max(r.edition) as edition from app.rule_editions r where r.scope <> 'privacy' group by r.scope) n
    where not exists (select from app.rule_acceptances a where a.account_id = app.me() and a.scope = n.scope and a.edition = n.edition) $$;
-- For every door that needs them: `perform app.need_rules('community')` before a comment, 'creator' before an upload.
create function app.need_rules(p_scope text) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if p_scope = any (app.rules_open()) then raise exception 'accept the current rules first' using errcode = 'TS006'; end if;
end $$;
create function app.guard_rules() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.need_rules('creator');
  return new;
end $$;
create trigger guard_rules before insert on app.media_assets for each row when (session_user = 'app_user') execute function app.guard_rules();
create trigger guard_rules before update of state on app.dramas for each row
  when (session_user = 'app_user' and old.state <> new.state and new.state in ('scheduled', 'published')) execute function app.guard_rules();
create trigger guard_rules before update of state on app.episodes for each row
  when (session_user = 'app_user' and old.state <> new.state and new.state in ('scheduled', 'published')) execute function app.guard_rules();

-- One row that everybody reads for 90 days among their own notices: no row per person, and who joins later sees it too.
create table app.broadcasts (
  id         uuid primary key default uuidv7(),
  kind       text not null check (kind in ('rules_reminder')),
  created_at timestamptz not null default now()
);
create index broadcasts_time_idx on app.broadcasts (created_at);
create function app.remind_rules(p_now timestamptz) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('app.broadcasts', 0));
  insert into app.broadcasts (kind, created_at) select 'rules_reminder', p_now where exists (select from app.rule_editions)
    and not exists (select from app.broadcasts b where b.kind = 'rules_reminder' and b.created_at > p_now - interval '85 days');
  return found;
end $$;

-- What a person allows (VD-718). The last row of a purpose counts; no row is a no.
create table app.consents (
  id         uuid primary key default uuidv7(),
  account_id uuid not null references app.accounts (id),
  purpose    text not null check (purpose in ('messages', 'suggestions', 'research', 'offers')),
  given      boolean not null,
  edition    integer not null,                                             -- of the privacy text that was on the screen
  locale     text not null check (locale in ('en', 'hi')),
  said_at    timestamptz not null,                                         -- on the phone, never later than now
  created_at timestamptz not null default clock_timestamp()
);
create index consents_last_idx on app.consents (account_id, purpose, created_at desc, id desc);
create function app.may_use(p_account uuid, p_purpose text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select c.given from app.consents c where c.account_id = p_account and c.purpose = p_purpose order by c.created_at desc, c.id desc limit 1), false) $$;
-- A no counts whenever it arrives. A yes must be newer than the last word and must have seen the current text.
create function app.consent(p_purpose text, p_given boolean, p_edition integer, p_locale text, p_at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_at timestamptz := least(p_at, now());
begin
  perform pg_advisory_xact_lock(hashtextextended(concat('consent:', app.me(), p_purpose), 0));
  if p_given then
    if p_edition is distinct from (select max(r.edition) from app.rule_editions r where r.scope = 'privacy') then raise exception 'an older text' using errcode = 'TS002'; end if;
    if exists (select from app.consents c where c.account_id = app.me() and c.purpose = p_purpose and c.said_at > v_at) then
      raise exception 'a newer choice stands' using errcode = 'TS004'; end if;
  end if;
  insert into app.consents (account_id, purpose, given, edition, locale, said_at) values (app.me(), p_purpose, p_given, p_edition, p_locale, v_at);
  return true;
end $$;
create trigger consents_kept before update or delete on app.consents for each row when (current_setting('try.erasing', true) is distinct from 'on') execute function app.never_changes();

do $$ declare t text; f text; begin
  foreach t in array array['rule_editions', 'rule_acceptances', 'broadcasts', 'consents'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format('create policy %I on app.%I for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()))', t || '_program', t);
    execute format('create policy %I on app.%I for select to app_worker using ((select app.worker_id()) is not null)', t || '_worker', t);
    execute format('grant select on app.%I to app_worker', t);
  end loop;
  foreach f in array array['app.rules_now(text)', 'app.rules_publish(text, text, text)', 'app.accept_rules(text, integer, text)', 'app.rules_open()', 'app.need_rules(text)',
      'app.consent(text, boolean, integer, text, timestamptz)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
end $$;
revoke all on function app.never_changes(), app.guard_rules(), app.remind_rules(timestamptz), app.may_use(uuid, text) from public;
grant execute on function app.remind_rules(timestamptz), app.may_use(uuid, text) to app_worker;
-- Published texts and the reminder are the same for everybody and hold nothing about anybody.
create policy rule_editions_read on app.rule_editions for select to app_user using (published_at <= now());
create policy broadcasts_read on app.broadcasts for select to app_user using (created_at > now() - interval '90 days');
create policy rule_acceptances_own on app.rule_acceptances for select to app_user using (account_id = (select app.me()));
create policy consents_own on app.consents for select to app_user using (account_id = (select app.me()));
grant select (scope, edition, locale, body, digest, published_at) on app.rule_editions to app_user;
grant select on app.broadcasts, app.rule_acceptances, app.consents to app_user;
