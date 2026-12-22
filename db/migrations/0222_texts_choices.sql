-- VD-717, VD-718 · The first comment waits for the rules too. The privacy notice in English and the 22 languages of the Eighth
-- Schedule, each with its signatures. One question about a person's yes, for every send and every use.

-- VD-717.03: one guard for every door; the trigger names the text the door needs. A comment that is sent again never comes here.
create or replace function app.guard_rules() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.need_rules(coalesce(tg_argv[0], 'creator'));
  return new;
end $$;
create trigger guard_rules before insert on app.comments for each row when (session_user = 'app_user') execute function app.guard_rules('community');

-- VD-718.02: only a row without a hole is an answer, and only its yes is a yes.
create or replace function app.may_use(p_account uuid, p_purpose text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select c is not null and c.given from app.consents c where c.account_id = p_account and c.purpose = p_purpose order by c.created_at desc, c.id desc limit 1), false) $$;
-- Ruling 25: what somebody did steers his feed only after his yes (0042 waited for this answer).
create or replace function app.history_allowed() returns boolean language sql stable security definer set search_path = '' as $$
  select app.may_use(app.me(), 'suggestions') $$;
-- VD-718.04, ruling 63: a yes that is older than the last word is an act on an older state, as is a yes to an older text.
create or replace function app.consent(p_purpose text, p_given boolean, p_edition integer, p_locale text, p_at timestamptz) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_at timestamptz := least(p_at, now());
begin
  perform pg_advisory_xact_lock(hashtextextended(concat('consent:', app.me(), p_purpose), 0));
  if p_given then
    if p_edition is distinct from (select max(r.edition) from app.rule_editions r where r.scope = 'privacy') then raise exception 'an older text' using errcode = 'TS002'; end if;
    if exists (select from app.consents c where c.account_id = app.me() and c.purpose = p_purpose and c.said_at > v_at) then
      raise exception 'a newer choice stands' using errcode = 'TS002'; end if;
  end if;
  insert into app.consents (account_id, purpose, given, edition, locale, said_at) values (app.me(), p_purpose, p_given, p_edition, p_locale, v_at);
  return true;
end $$;

-- VD-718.08. English first, then the 22 languages by their codes.
create function app.notice_languages() returns text[] language sql immutable set search_path = '' as $$
  select '{en,as,bn,brx,doi,gu,hi,kn,ks,kok,mai,ml,mni,mr,ne,or,pa,sa,sat,sd,ta,te,ur}'::text[] $$;
alter table app.rule_editions drop constraint rule_editions_locale_check,
  add constraint rule_editions_locale_check check (locale in ('en', 'hi') or (scope = 'privacy' and locale = any (app.notice_languages())));
alter table app.consents drop constraint consents_locale_check,
  add constraint consents_locale_check check (locale = any (app.notice_languages()));
-- What a lawyer and a native reader signed on paper, by the print of the very text they read. The same text in a later edition
-- keeps its signatures; any other text has none.
create table app.text_signatures (
  digest     text not null check (digest ~ '^[0-9a-f]{64}$'),
  role       text not null check (role in ('lawyer', 'reader')),
  name       text not null check (char_length(name) between 3 and 200),
  signed_on  date not null,
  entered_by uuid not null references app.accounts (id),
  created_at timestamptz not null default now(),
  primary key (digest, role)
);
create index text_signatures_by_idx on app.text_signatures (entered_by);
create trigger text_signatures_kept before update or delete on app.text_signatures for each row execute function app.never_changes();
alter table app.text_signatures enable row level security;
alter table app.text_signatures force row level security;
create policy text_signatures_program on app.text_signatures for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
create policy text_signatures_worker on app.text_signatures for select to app_worker using ((select app.worker_id()) is not null);
grant select on app.text_signatures to app_worker;
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, why) values ('text_signatures', 'entered_by = $1', 'what staff wrote down from a signed paper');
alter table app.data_map force row level security;

-- The 23 places of the current edition. A text is ready when both dates stand.
create function app.notice_slots() returns table (locale text, edition integer, digest text, body text, published_at timestamptz, lawyer text, reader text)
language sql stable security definer set search_path = '' as $$
  select l.locale, r.edition, r.digest, r.body, r.published_at,
    (select s.signed_on::text from app.text_signatures s where s.digest = r.digest and s.role = 'lawyer'),
    (select s.signed_on::text from app.text_signatures s where s.digest = r.digest and s.role = 'reader')
  from unnest(app.notice_languages()) with ordinality l (locale, n) left join app.rules_now('privacy') r on r.locale = l.locale order by l.n $$;
create function app.notice_add(p_edition integer, p_locale text, p_body text) returns text language plpgsql security definer set search_path = '' as $$
declare v_digest text;
begin
  if not app.has_role('admin') then raise exception 'not an admin' using errcode = 'TS003'; end if;
  if p_edition is distinct from (select max(r.edition) from app.rule_editions r where r.scope = 'privacy') then raise exception 'not the current edition' using errcode = 'TS002'; end if;
  insert into app.rule_editions (scope, edition, locale, body, published_by) values ('privacy', p_edition, p_locale, p_body, app.me()) on conflict do nothing;
  select r.digest into v_digest from app.rule_editions r where r.scope = 'privacy' and r.edition = p_edition and r.locale = p_locale and r.body = p_body;
  if v_digest is null then raise exception 'this edition has another text in this language' using errcode = 'TS004'; end if;
  perform app.log_act('rules.language', null, app.me(), concat_ws('_', 'privacy', p_edition, p_locale));
  return v_digest;
end $$;
create function app.text_sign(p_digest text, p_role text, p_name text, p_on date) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_role('admin') then raise exception 'not an admin' using errcode = 'TS003'; end if;
  if not exists (select from app.rule_editions r where r.scope = 'privacy' and r.digest = p_digest) then raise exception 'no such text' using errcode = 'TS001'; end if;
  insert into app.text_signatures (digest, role, name, signed_on, entered_by) values (p_digest, p_role, p_name, p_on, app.me()) on conflict do nothing;
  if not exists (select from app.text_signatures s where s.digest = p_digest and s.role = p_role and s.name = p_name and s.signed_on = p_on) then
    raise exception 'signed by somebody else already' using errcode = 'TS004'; end if;
  perform app.log_act('rules.signature', null, app.me(), p_role || '_' || left(p_digest, 16));
  return true;
end $$;
revoke all on function app.notice_languages(), app.notice_slots(), app.notice_add(integer, text, text), app.text_sign(text, text, text, date) from public;
grant execute on function app.notice_slots(), app.notice_add(integer, text, text), app.text_sign(text, text, text, date) to app_user;
