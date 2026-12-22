-- VD-708 · Strikes: a machine asks and a person decides; what a pause stops and until when; how many files somebody may send in a day;
-- the phone number of an ended channel; and the end of a channel by two people.

-- One line of a long function changes in place, so its newest body stays, whoever wrote it. A line that is not there stops this.
create or replace function pg_temp.mend(p_function text, p_old text, p_new text) returns void language plpgsql as $$
declare v text := pg_get_functiondef(p_function::regprocedure);
begin
  if position(p_old in v) = 0 then raise exception '% has no such line: %', p_function, p_old; end if;
  execute replace(v, p_old, p_new);
end $$;

-- VD-708.02. A channel goes by a person's word alone; a restored database repeats one that was given before.
alter table app.restrictions add constraint restrictions_person_check
  check (by_id is not null or effect <> 'removal' or target_kind not in ('channel', 'account') or source in ('deletion', 'restore'));
-- What the machine blocks lies on one case about its channel: twenty files are one line of the reviewer's list.
create function app.verdict_new() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.join_case('channel', d.channel_id, app.clock('nudity')) from app.media_assets m join app.dramas d on d.id = m.drama_id where m.id = new.asset_id;
  return null;
end $$;
create trigger verdict_new after insert on app.safety_verdicts for each row when (session_user = 'app_worker' and new.verdict = 'block' and new.staff_id is null) execute function app.verdict_new();
select pg_temp.mend('app.case_file(uuid)', $q$      'order', (select$q$,
  $q$      'blocked', coalesce((select jsonb_agg(jsonb_build_object('media', b.id, 'kind', b.kind, 'drama', b.drama_id, 'episode', b.episode_id, 'at', b.updated_at) order by b.updated_at)
      from (select m.* from app.media_assets m where c.target_kind = 'channel' and m.owner_id = app.owner_of('channel', c.target_id) and m.state = 'review' and m.reason = 'SAFETY_BLOCKED' limit 200) b), '[]'),
      'order', (select$q$);

-- VD-708.03, VD-708.06. The refusal names the end of the pause, and none when nobody knows one. What was planned counts from its own
-- time: inside a pause it never goes out by itself, and its new time lies after the end.
create or replace function app.guard_pause() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_at timestamptz := case when old.state = new.state then new.release_at else least(now(), new.release_at) end;
  v_until timestamptz := (select max(s.paused_until) from app.strikes s where s.account_id = new.owner_id and s.voided_at is null and s.paused_until > v_at);
  v_open boolean := app.stopped(new.owner_id, case tg_op when 'INSERT' then 'upload' else 'release' end) or exists (select from app.channels c where c.owner_id = new.owner_id and c.held);
begin
  if v_until is null and not v_open then return new; end if;
  if session_user = 'app_user' then
    raise exception 'uploads and releases are paused' using errcode = 'TS008',
      detail = jsonb_build_object('until', case when not v_open then to_char(v_until at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') end)::text; end if;
  return null;                                                             -- the worker's release round passes over this one
end $$;
drop trigger guard_pause on app.dramas;
drop trigger guard_pause on app.episodes;
create trigger guard_pause before update of state, release_at on app.dramas for each row when (session_user in ('app_user', 'app_worker')
  and new.state in ('scheduled', 'published') and (old.state, old.release_at) is distinct from (new.state, new.release_at)) execute function app.guard_pause();
create trigger guard_pause before update of state, release_at on app.episodes for each row when (session_user in ('app_user', 'app_worker')
  and new.state in ('scheduled', 'published') and (old.state, old.release_at) is distinct from (new.state, new.release_at)) execute function app.guard_pause();
select pg_temp.mend('app.give_strike(app.cases)', '    if not v_first and v_n >= 3 then',
  $q$    insert into app.notices (owner_id, kind, rule, target_kind, target_id, until, strike_id)
      select distinct v_owner, 'release_held', v.category, 'drama', x.id, s.paused_until, s.id
        from app.strikes s, (select d.id, d.release_at from app.dramas d where d.owner_id = v_owner and d.state = 'scheduled'
          union all select e.drama_id, e.release_at from app.episodes e where e.owner_id = v_owner and e.state = 'scheduled') x
        where s.id = v_id and x.release_at between now() - interval '10 minutes' and s.paused_until;
    if not v_first and v_n >= 3 then$q$);

-- VD-708.09. How many files somebody may send in 24 hours: the standing of an account names its line of the one table. None in a pause or a stop.
alter table app.velocity_rules no force row level security;
insert into app.velocity_rules (action, scope, every, most) values
  ('upload', 'new', '1 day', 200), ('upload', 'clean', '1 day', 500), ('upload', 'strike', '1 day', 20), ('upload', 'after_strike', '1 day', 100);
alter table app.velocity_rules force row level security;
drop function app.upload_limit(), app.upload_limit_of(uuid);
create function app.upload_limit_of(p_account uuid, out per_day integer, out paused_until timestamptz, out standing text) language plpgsql stable set search_path = '' as $$
declare v_open boolean := app.stopped(p_account, 'upload') or exists (select from app.channels c where c.owner_id = p_account and c.held);
begin
  select case when not v_open then max(s.paused_until) filter (where s.paused_until > now()) end,
      case when bool_or(s.level = 'strike' and s.ends_at > now()) then 'strike' when bool_or(s.level = 'strike' and s.ends_at > now() - interval '30 days') then 'after_strike'
        when bool_or(s.ends_at > now()) then 'new'
        when exists (select from app.accounts a where a.id = p_account and a.created_at < now() - interval '30 days')
          and exists (select from app.dramas d where d.owner_id = p_account and d.published_at is not null) then 'clean' else 'new' end
    into paused_until, standing from app.strikes s where s.account_id = p_account and s.voided_at is null;
  per_day := case when v_open or paused_until is not null then 0
    else (select r.most from app.velocity_rules r where (r.action, r.scope, r.every) = ('upload', standing, interval '1 day')) end;
end $$;
create function app.upload_limit(out per_day integer, out paused_until timestamptz, out standing text) language sql stable security definer set search_path = '' as $$
  select * from app.upload_limit_of(app.me()) $$;
revoke all on function app.upload_limit(), app.upload_limit_of(uuid) from public;
grant execute on function app.upload_limit() to app_user;

-- VD-708.10. The number of an ended channel, as accounts has it (0026): a hash with a key that is not in the database. It outlives the
-- account, so that who deletes it opens no second channel with the same number; a lift of the ending makes it mean nothing.
create table app.ended_numbers (
  restriction_id uuid primary key references app.restrictions (id),
  phone_hash     bytea not null
);
create index ended_numbers_phone_idx on app.ended_numbers (phone_hash);
create function app.number_ended() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app.ended_numbers (restriction_id, phone_hash) select new.id, a.phone_hash from app.accounts a where a.id = new.owner_id;
  return null;
end $$;
create trigger number_ended after insert on app.restrictions for each row
  when (new.effect = 'removal' and new.target_kind in ('channel', 'account') and new.source <> 'deletion') execute function app.number_ended();
create function app.guard_ended() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  select r.id into v_id from app.ended_numbers x join app.restrictions r on r.id = x.restriction_id
    where (r.owner_id = new.owner_id or x.phone_hash = (select a.phone_hash from app.accounts a where a.id = new.owner_id))
      and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)
    order by r.owner_id = new.owner_id desc limit 1;
  if v_id is null then return new; end if;
  raise exception 'the channel of this number was ended' using errcode = 'TS012',             -- nobody learns of another one's notice
    detail = jsonb_build_object('notice', (select coalesce(n.head_id, n.id) from app.notices n where n.restriction_id = v_id and n.owner_id = new.owner_id order by n.id limit 1))::text;
end $$;
create trigger guard_ended before insert on app.channels for each row when (session_user = 'app_user') execute function app.guard_ended();
alter table app.ended_numbers enable row level security; alter table app.ended_numbers force row level security;
create policy ended_numbers_program on app.ended_numbers for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, why) values
  ('ended_numbers', 'restriction_id in (select r.id from app.restrictions r where r.owner_id = $1)', 'a keyed hash: who leaves opens no second channel with the same number');
alter table app.data_map force row level security;

-- VD-708.12. {"kind": "channel"}: one grave breach takes the whole channel. Whatever its rank, a second person says yes to exactly this,
-- a senior, or in a sealed case one more of child safety. Each end of a channel reads as one; the channel of somebody who shows nothing
-- there is a public name (ruling 35) and goes as one (VD-707.11).
select pg_temp.mend('app.case_only(uuid, integer, jsonb)', $q$    when 'cover' then select$q$,
  $q$    when 'channel' then select c.id into v_id from app.channels c where c.owner_id = app.owner_of(v.target_kind, v.target_id);
    when 'cover' then select$q$);
select pg_temp.mend('app.case_only(uuid, integer, jsonb)', $q$when 'acts' then 'account' else$q$,
  $q$when 'acts' then 'account' when 'channel' then 'channel' else$q$);
select pg_temp.mend('app.case_only(uuid, integer, jsonb)', 'v_id is null or exists (select',
  $q$v_id is null or v.second_by is not null or p ->> 'kind' <> 'channel' and exists (select$q$);
select pg_temp.mend('app.case_decide(uuid, integer, text, boolean)', 'v.second_by = app.me() or not app.has_role(',
  'v.second_by = app.me() or not v.sealed and not app.has_role(');
select pg_temp.mend('app.case_decide(uuid, integer, text, boolean)', 'v.rank > 3 and v.second_by is null and app.needs_second(v) then',
  $q$v.second_by is null and (v.part ->> 'kind' = 'channel' or v.rank > 3 and app.needs_second(v)) then$q$);
select pg_temp.mend('app.restriction_changed()', $q$when v.rule = 'channel_end' then$q$,
  $q$when v.target_kind = 'account' or v.target_kind = 'channel' and exists (select from app.dramas d where d.channel_id = v.target_id) then$q$);
select pg_temp.mend('app.restriction_changed()', $q$array_to_string(v.parts, '_') when$q$,
  $q$array_to_string(v.parts, '_') when v.target_kind = 'channel' and not exists (select from app.dramas d where d.channel_id = v.target_id) then 'name' when$q$);
select pg_temp.mend('app.tell_owner()', $q$if new.kind = 'channel_ended' then$q$,
  $q$if new.kind = 'channel_ended' and new.rule = 'channel_end' then$q$);

revoke all on function app.verdict_new(), app.number_ended(), app.guard_ended() from public;
