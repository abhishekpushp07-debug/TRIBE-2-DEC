drop function app.text_sign(text, text, text, date), app.notice_add(integer, text, text), app.notice_slots();
drop table app.text_signatures;
alter table app.data_map no force row level security;
delete from app.data_map where relation = 'text_signatures';
alter table app.data_map force row level security;
alter table app.consents drop constraint consents_locale_check, add constraint consents_locale_check check (locale in ('en', 'hi'));
alter table app.rule_editions drop constraint rule_editions_locale_check, add constraint rule_editions_locale_check check (locale in ('en', 'hi'));
drop function app.notice_languages();
create or replace function app.consent(p_purpose text, p_given boolean, p_edition integer, p_locale text, p_at timestamptz) returns boolean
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
create or replace function app.history_allowed() returns boolean language sql stable security invoker set search_path = '' as $$ select false $$;
create or replace function app.may_use(p_account uuid, p_purpose text) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select c.given from app.consents c where c.account_id = p_account and c.purpose = p_purpose order by c.created_at desc, c.id desc limit 1), false) $$;
drop trigger guard_rules on app.comments;
create or replace function app.guard_rules() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.need_rules('creator');
  return new;
end $$;
