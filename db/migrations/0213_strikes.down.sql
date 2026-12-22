create or replace function pg_temp.mend(p_function text, p_old text, p_new text) returns void language plpgsql as $$
declare v text := pg_get_functiondef(p_function::regprocedure);
begin
  if position(p_old in v) = 0 then raise exception '% has no such line: %', p_function, p_old; end if;
  execute replace(v, p_old, p_new);
end $$;
select pg_temp.mend('app.tell_owner()', $q$if new.kind = 'channel_ended' and new.rule = 'channel_end' then$q$,
  $q$if new.kind = 'channel_ended' then$q$);
select pg_temp.mend('app.restriction_changed()', $q$array_to_string(v.parts, '_') when v.target_kind = 'channel' and not exists (select from app.dramas d where d.channel_id = v.target_id) then 'name' when$q$,
  $q$array_to_string(v.parts, '_') when$q$);
select pg_temp.mend('app.restriction_changed()', $q$when v.target_kind = 'account' or v.target_kind = 'channel' and exists (select from app.dramas d where d.channel_id = v.target_id) then$q$,
  $q$when v.rule = 'channel_end' then$q$);
select pg_temp.mend('app.case_decide(uuid, integer, text, boolean)', $q$v.second_by is null and (v.part ->> 'kind' = 'channel' or v.rank > 3 and app.needs_second(v)) then$q$,
  'v.rank > 3 and v.second_by is null and app.needs_second(v) then');
select pg_temp.mend('app.case_decide(uuid, integer, text, boolean)', 'v.second_by = app.me() or not v.sealed and not app.has_role(',
  'v.second_by = app.me() or not app.has_role(');
select pg_temp.mend('app.case_only(uuid, integer, jsonb)', $q$v_id is null or v.second_by is not null or p ->> 'kind' <> 'channel' and exists (select$q$,
  'v_id is null or exists (select');
select pg_temp.mend('app.case_only(uuid, integer, jsonb)', $q$when 'acts' then 'account' when 'channel' then 'channel' else$q$,
  $q$when 'acts' then 'account' else$q$);
select pg_temp.mend('app.case_only(uuid, integer, jsonb)', $q$    when 'channel' then select c.id into v_id from app.channels c where c.owner_id = app.owner_of(v.target_kind, v.target_id);
    when 'cover' then select$q$,
  $q$    when 'cover' then select$q$);
drop trigger guard_ended on app.channels;
drop trigger number_ended on app.restrictions;
drop function app.guard_ended(), app.number_ended();
alter table app.data_map no force row level security;
delete from app.data_map where relation = 'ended_numbers';
alter table app.data_map force row level security;
drop table app.ended_numbers;
drop function app.upload_limit(), app.upload_limit_of(uuid);
create function app.upload_limit_of(p_account uuid, out per_day integer, out paused_until timestamptz) language plpgsql stable set search_path = '' as $$
begin
  select max(s.paused_until) into paused_until from app.strikes s where s.account_id = p_account and s.voided_at is null and s.paused_until > now();
  if paused_until is not null or app.stopped(p_account, 'upload') or exists (select from app.channels c where c.owner_id = p_account and c.held) then per_day := 0;
  elsif exists (select from app.strikes s where s.account_id = p_account and s.voided_at is null and s.level = 'strike' and s.ends_at > now()) then per_day := 20;
  elsif exists (select from app.accounts a where a.id = p_account and a.created_at < now() - interval '30 days')
    and exists (select from app.dramas d where d.owner_id = p_account and d.published_at is not null)
    and not exists (select from app.strikes s where s.account_id = p_account and s.voided_at is null and s.ends_at > now()) then per_day := 500;
  else per_day := 200; end if;
end $$;
create function app.upload_limit(out per_day integer, out paused_until timestamptz) language sql stable security definer set search_path = '' as $$
  select * from app.upload_limit_of(app.me()) $$;
revoke all on function app.upload_limit(), app.upload_limit_of(uuid) from public;
grant execute on function app.upload_limit() to app_user;
alter table app.velocity_rules no force row level security;
delete from app.velocity_rules where action = 'upload';
alter table app.velocity_rules force row level security;
select pg_temp.mend('app.give_strike(app.cases)', $q$    insert into app.notices (owner_id, kind, rule, target_kind, target_id, until, strike_id)
      select distinct v_owner, 'release_held', v.category, 'drama', x.id, s.paused_until, s.id
        from app.strikes s, (select d.id, d.release_at from app.dramas d where d.owner_id = v_owner and d.state = 'scheduled'
          union all select e.drama_id, e.release_at from app.episodes e where e.owner_id = v_owner and e.state = 'scheduled') x
        where s.id = v_id and x.release_at between now() - interval '10 minutes' and s.paused_until;
    if not v_first and v_n >= 3 then$q$,
  '    if not v_first and v_n >= 3 then');
select pg_temp.mend('app.case_file(uuid)', $q$      'blocked', coalesce((select jsonb_agg(jsonb_build_object('media', b.id, 'kind', b.kind, 'drama', b.drama_id, 'episode', b.episode_id, 'at', b.updated_at) order by b.updated_at)
      from (select m.* from app.media_assets m where c.target_kind = 'channel' and m.owner_id = app.owner_of('channel', c.target_id) and m.state = 'review' and m.reason = 'SAFETY_BLOCKED' limit 200) b), '[]'),
      'order', (select$q$,
  $q$      'order', (select$q$);
drop trigger guard_pause on app.dramas;
drop trigger guard_pause on app.episodes;
create or replace function app.guard_pause() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not app.stopped(new.owner_id, case tg_op when 'INSERT' then 'upload' else 'release' end)
    and not exists (select from app.strikes s where s.account_id = new.owner_id and s.voided_at is null and s.paused_until > now())
    and not exists (select from app.channels c where c.owner_id = new.owner_id and c.held) then return new; end if;
  if session_user = 'app_user' then raise exception 'uploads and releases are paused' using errcode = 'TS008'; end if;
  return null;                                                             -- the worker's release round passes over this one
end $$;
create trigger guard_pause before update of state on app.dramas for each row
  when (session_user in ('app_user', 'app_worker') and old.state <> new.state and new.state in ('scheduled', 'published')) execute function app.guard_pause();
create trigger guard_pause before update of state on app.episodes for each row
  when (session_user in ('app_user', 'app_worker') and old.state <> new.state and new.state in ('scheduled', 'published')) execute function app.guard_pause();
drop trigger verdict_new on app.safety_verdicts;
drop function app.verdict_new();
alter table app.restrictions drop constraint restrictions_person_check;
