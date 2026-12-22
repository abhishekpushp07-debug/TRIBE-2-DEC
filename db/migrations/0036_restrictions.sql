-- VD phase 7 · Safety, part 2: restrictions, what a decision does, notices, appeals and strikes.
-- One row per reason, and one lift row that ends that reason alone. held is worked out from them, never written by hand.
create table app.restrictions (
  id          uuid primary key default uuidv7(),
  target_kind text not null check (target_kind in ('drama', 'episode', 'channel', 'comment', 'account')),
  target_id   uuid not null,
  owner_id    uuid references app.accounts (id),                           -- whose thing it is
  -- hold: hidden until a person has looked. removal: decided. freeze: an account that cannot post, upload or release; what is
  -- public already plays on.
  effect      text not null check (effect in ('hold', 'removal', 'freeze') and (effect <> 'freeze' or target_kind = 'account')),
  source      text not null check (source in ('report', 'staff', 'match', 'claim', 'deletion', 'restore')),
  rule        text not null check (rule ~ '^[a-z][a-z_]{2,29}$'),
  case_id     uuid references app.cases (id),
  by_id       uuid references app.accounts (id),                           -- the staff member; null: a machine or the owner's own request
  created_at  timestamptz not null default now(),
  check (case_id is not null or source = 'deletion'),
  check (by_id is not null or source not in ('staff', 'claim'))
);
create index restrictions_target_idx on app.restrictions (target_kind, target_id);
create index restrictions_owner_idx on app.restrictions (owner_id);
create index restrictions_case_idx on app.restrictions (case_id);
create index restrictions_by_idx on app.restrictions (by_id);
create index restrictions_removal_idx on app.restrictions (created_at) where effect = 'removal';
create table app.restriction_lifts (
  restriction_id uuid primary key references app.restrictions (id),
  by_id          uuid references app.accounts (id),
  why            text not null check (why ~ '^[A-Z][A-Z_]{1,40}$'),
  created_at     timestamptz not null default now()
);
create index restriction_lifts_by_idx on app.restriction_lifts (by_id);

create function app.restricted(p_kind text, p_id uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.restrictions r where r.target_kind = p_kind and r.target_id = p_id and r.effect <> 'freeze'
    and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) $$;
revoke all on function app.restricted(text, uuid) from public;
grant execute on function app.restricted(text, uuid) to app_worker;

create function app.frozen(p_account uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.restrictions r where r.target_kind = 'account' and r.target_id = p_account
    and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) $$;
revoke all on function app.frozen(uuid) from public;
grant execute on function app.frozen(uuid) to app_worker;

-- The word of a page (0020) for what these rows decided. An order and a claim are the law, whoever asked to leave took it along,
-- and a hold says nothing: nobody is told that something is being looked at.
create or replace function app.ruled_word(p_kind text, p_id uuid) returns text language sql stable set search_path = '' as $$
  select case when bool_or(r.effect = 'removal' and (r.source = 'claim' or r.rule in ('court_order', 'copyright'))) then 'legal'
      when bool_or(r.effect = 'removal') then 'rules' when bool_or(r.source = 'deletion') then 'creator' end
    from app.restrictions r where r.effect <> 'freeze' and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)
      and (r.target_kind = p_kind and r.target_id = p_id
        or p_kind = 'channel' and r.target_kind = 'account' and r.target_id = (select c.owner_id from app.channels c where c.id = p_id)) $$;
-- What is held is evidence: its owner cannot destroy it, a draft that was never released included.
create policy dramas_sealed on app.dramas as restrictive for delete to app_user using (not held);
create policy episodes_sealed on app.episodes as restrictive for delete to app_user using (not held);

-- Writes held again from the rows, also where it stays as it is: a page then says the reason that stands now (0020). Each step
-- locks first and then reads, so a lift and a new reason that race each other always end with what is true. The purge event follows from held itself (0024), so it cannot be forgotten or doubled.
create function app.settle_dramas(p_dramas uuid[]) returns void language plpgsql set search_path = '' as $$
begin
  perform from app.dramas where id = any (p_dramas) order by id for update;
  update app.dramas d set held = t.held from (
    select x.id, c.held or c.state <> 'active' or app.restricted('drama', x.id) as held
      from app.dramas x join app.channels c on c.id = x.channel_id where x.id = any (p_dramas)) t
   where d.id = t.id;
end $$;
create function app.settle_hold(p_kind text, p_id uuid) returns void language plpgsql set search_path = '' as $$
declare v_channel uuid;
begin
  case p_kind
    when 'episode' then
      perform from app.episodes where id = p_id for update;
      update app.episodes set held = app.restricted('episode', p_id) where id = p_id;
    when 'drama' then perform app.settle_dramas(array[p_id]);
    when 'channel', 'account' then
      select id into v_channel from app.channels where case p_kind when 'channel' then id else owner_id end = p_id for update;
      update app.channels c set held = t.held from (select app.restricted('channel', x.id) or app.restricted('account', x.owner_id) as held
        from app.channels x where x.id = v_channel) t where c.id = v_channel;
      perform app.settle_dramas(array(select id from app.dramas where channel_id = v_channel));
    else null;                                                               -- comments: their own table asks app.restricted()
  end case;
end $$;
create function app.restriction_changed() returns trigger language plpgsql security definer set search_path = '' as $$
declare v app.restrictions;
begin
  if tg_table_name = 'restrictions' then v := new; else select * into v from app.restrictions where id = new.restriction_id; end if;
  if v.effect <> 'freeze' then perform app.settle_hold(v.target_kind, v.target_id); end if;
  -- The owner learns of it in the same step. A case about a child names no accusation.
  if v.source <> 'deletion' and to_jsonb(new) ->> 'why' is distinct from 'REPLACED' then
    insert into app.notices (owner_id, kind, rule, target_kind, target_id, restriction_id) select v.owner_id,
      case when tg_table_name = 'restriction_lifts' then 'lifted' when v.effect = 'freeze' then 'frozen' when v.effect = 'hold' then 'held'
        when v.rule = 'channel_end' then 'channel_ended' else 'removed' end,
      case when c.sealed or c.category = 'underage' then 'safety_review' else v.rule end, v.target_kind, v.target_id, v.id from app.cases c where c.id = v.case_id;
  end if;
  return null;
end $$;
create trigger restriction_changed after insert on app.restrictions for each row execute function app.restriction_changed();
create trigger restriction_changed after insert on app.restriction_lifts for each row execute function app.restriction_changed();
create function app.channel_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform app.settle_dramas(array(select id from app.dramas where channel_id = new.id)); return null; end $$;
create trigger channel_changed after update of state on app.channels for each row when (old.state <> new.state) execute function app.channel_changed();

create function app.restrict(p_kind text, p_id uuid, p_effect text, p_source text, p_rule text, p_case uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := app.owner_of(p_kind, p_id); v_id uuid; v_clock app.clocks;
begin
  if v_owner is null then raise exception 'no such target' using errcode = 'TS001'; end if;
  if p_case is null and p_source <> 'deletion' then                        -- what a machine holds, a person looks at
    v_clock := app.clock(p_rule);
    if v_clock.category is null then raise exception 'no such rule' using errcode = '22023'; end if;
    p_case := app.join_case(p_kind, p_id, v_clock);
  end if;
  insert into app.restrictions (target_kind, target_id, owner_id, effect, source, rule, case_id, by_id)
    values (p_kind, p_id, v_owner, p_effect, p_source, p_rule, p_case, case when p_source in ('staff', 'claim') then app.me() end) returning id into v_id;
  return v_id;
end $$;
create function app.lift(p_restriction uuid, p_why text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  insert into app.restriction_lifts (restriction_id, by_id, why) values (p_restriction, app.me(), p_why) on conflict do nothing;
  return found;
end $$;
revoke all on function app.settle_dramas(uuid[]), app.settle_hold(text, uuid), app.restriction_changed(), app.channel_changed(),
  app.restrict(text, uuid, text, text, text, uuid), app.lift(uuid, text) from public;
grant execute on function app.restrict(text, uuid, text, text, text, uuid), app.lift(uuid, text) to app_worker;

-- The two-hour kinds are hidden before anyone looks. That could be turned against a creator, so it has two brakes: what a
-- person has already looked at and cleared for the same reason is not hidden again, and one reporter hides only a few
-- things a day. Either way the case stands first in line with its two-hour clock.
-- Who found the same file harmless before, under the same rule.
create function app.cleared_by(v app.cases) returns uuid language sql stable set search_path = '' as $$
  select c.decided_by from app.cases c where c.target_kind = v.target_kind and c.target_id = v.target_id and c.media_id is not distinct from v.media_id
    and c.category = v.category and c.decision = 'no_breach' order by c.decided_at desc limit 1 $$;
create function app.hide_first(p_case uuid, p_category text, p_keys jsonb) returns void language plpgsql set search_path = '' as $$
declare v app.cases; v_cleared boolean;
begin
  select * into v from app.cases where id = p_case;
  v_cleared := app.cleared_by(v) is not null;
  if v.target_kind = 'service' or v.hide_at is not null or (v_cleared and p_category <> 'child_safety')
    or exists (select from app.restrictions r where r.case_id = v.id and r.source = 'report') or app.velocity('hide_first', p_keys) > 0 then return; end if;
  if v_cleared then update app.cases set hide_at = now() + interval '2 minutes' where id = v.id;
  elsif p_category = 'underage' then perform app.restrict('account', app.owner_of(v.target_kind, v.target_id), 'freeze', 'report', p_category, v.id);
  else perform app.restrict(v.target_kind, v.target_id, 'hold', 'report', p_category, v.id); end if;
end $$;
-- The worker, every ten seconds: a child comes before a creator's release. Only a look by somebody else than the person who
-- cleared the file keeps it up.
create function app.hide_unseen(p_now timestamptz) returns integer language plpgsql security definer set search_path = '' as $$
declare v app.cases; v_n integer := 0;
begin
  for v in select * from app.cases c where c.hide_at <= p_now order by c.hide_at limit 200 for update skip locked loop
    update app.cases set hide_at = null where id = v.id;
    if v.state = 'open' or (v.state = 'acknowledged' and v.owner_id = app.cleared_by(v)) then
      perform app.restrict(v.target_kind, v.target_id, 'hold', 'report', v.category, v.id); v_n := v_n + 1; end if;
  end loop;
  return v_n;
end $$;
grant execute on function app.hide_unseen(timestamptz) to app_worker;
revoke all on function app.cleared_by(app.cases), app.hide_unseen(timestamptz) from public;
revoke all on function app.hide_first(uuid, text, jsonb) from public;

-- A court or the law may ask to keep something longer than 180 days. The reason is private to the admins.
create table app.legal_holds (
  id          uuid primary key default uuidv7(),
  target_kind text not null check (target_kind in ('drama', 'episode', 'channel', 'account')),
  target_id   uuid not null,
  reason      text not null check (char_length(reason) between 3 and 200),
  review_on   date not null,
  set_by      uuid not null references app.accounts (id),
  created_at  timestamptz not null default now(),
  ended_at    timestamptz
);
create index legal_holds_target_idx on app.legal_holds (target_kind, target_id) where ended_at is null;
create index legal_holds_by_idx on app.legal_holds (set_by);
-- Any hold on the file's episode, drama, channel or owner keeps it.
create function app.kept_by_law(p_owner uuid, p_drama uuid default null, p_episode uuid default null) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.legal_holds h where h.ended_at is null and (h.target_kind, h.target_id) in (
    ('account', p_owner), ('drama', p_drama), ('episode', p_episode), ('channel', (select c.id from app.channels c where c.owner_id = p_owner)))) $$;
revoke all on function app.kept_by_law(uuid, uuid, uuid) from public;
grant execute on function app.kept_by_law(uuid, uuid, uuid) to app_worker;

create function app.legal_hold(p_kind text, p_id uuid, p_reason text, p_review date) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not app.has_role('admin') then raise exception 'admins only' using errcode = 'TS003'; end if;
  if app.owner_of(p_kind, p_id) is null then raise exception 'no such target' using errcode = 'TS001'; end if;
  insert into app.legal_holds (target_kind, target_id, reason, review_on, set_by) values (p_kind, p_id, p_reason, p_review, app.me()) returning id into v_id;
  perform app.log_act('legal_hold.set', null, v_id, p_kind);
  return v_id;
end $$;
create function app.legal_hold_end(p_id uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_role('admin') then raise exception 'admins only' using errcode = 'TS003'; end if;
  update app.legal_holds set ended_at = now() where id = p_id and ended_at is null;
  if not found then raise exception 'no such hold' using errcode = 'TS001'; end if;
  perform app.log_act('legal_hold.end', null, p_id, 'ended');
  return true;
end $$;
create function app.restriction_lift(p_id uuid, p_why text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_role('senior') then raise exception 'seniors only' using errcode = 'TS003'; end if;
  if not exists (select from app.restrictions r where r.id = p_id and r.source <> 'deletion') then raise exception 'no such restriction' using errcode = 'TS001'; end if;
  if not app.lift(p_id, p_why) then raise exception 'already lifted' using errcode = 'TS004'; end if;
  perform app.log_act('restriction.lift', (select r.case_id from app.restrictions r where r.id = p_id), p_id, p_why);
  return true;
end $$;
-- An attack hid many things: their first hides end in one act, and nothing else does. Each case stays open for its look, and
-- the same case hides only once. A child's case is looked at first.
create function app.undo_hides(p_cases uuid[]) returns integer language plpgsql security definer set search_path = '' as $$
declare r record; v_n integer := 0;
begin
  if not app.has_role('senior') then raise exception 'seniors only' using errcode = 'TS003'; end if;
  for r in select x.id, x.case_id from app.restrictions x join app.cases c on c.id = x.case_id
      where x.case_id = any (p_cases[1:200]) and x.effect = 'hold' and x.source = 'report' and x.by_id is null and c.category <> 'child_safety' and c.state in ('open', 'acknowledged') order by x.id loop
    if app.lift(r.id, 'ATTACK') then v_n := v_n + 1; perform app.log_act('restriction.lift', r.case_id, r.id, 'ATTACK'); end if;
  end loop;
  return v_n;
end $$;
-- The sealed copy: the files of a case, for the staff who may read that case.
create function app.case_files(p_case uuid) returns table (id uuid, kind text, episode_id uuid, state text, sha256 text, object_key text, package text)
language plpgsql security definer set search_path = '' as $$
declare v app.cases;
begin
  select * into v from app.cases c where c.id = p_case and case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end;
  if v.id is null then raise exception 'no such case' using errcode = 'TS001'; end if;
  perform app.log_act('case.files', p_case, null, v.category);
  return query select a.id, a.kind, a.episode_id, a.state, a.sha256, a.object_key, a.package from app.media_assets a
    where v.target_id = case v.target_kind when 'episode' then a.episode_id when 'drama' then a.drama_id when 'account' then a.owner_id
      when 'channel' then (select d.channel_id from app.dramas d where d.id = a.drama_id) end order by a.created_at limit 500;
end $$;

-- What the owner is told: one row per restriction, lift, refused appeal and strike. The words are the API's, in two languages.
create table app.notices (
  id             uuid primary key default uuidv7(),
  owner_id       uuid not null references app.accounts (id),
  kind           text not null check (kind in ('held', 'removed', 'frozen', 'lifted', 'channel_ended', 'appeal_refused', 'warning', 'strike', 'labelled', 'label_removed', 'rated')),
  rule           text not null check (rule ~ '^[a-z][a-z_]{2,29}$'),
  target_kind    text not null,
  target_id      uuid not null,
  restriction_id uuid references app.restrictions (id),
  until          timestamptz,                                              -- the end of an upload pause
  detail         text check (detail ~ '^[A-Za-z0-9_]{1,40}$'),             -- the new rating
  created_at     timestamptz not null default now()
);
create index notices_owner_idx on app.notices (owner_id, created_at desc);
create index notices_restriction_idx on app.notices (restriction_id);

-- One appeal per removal, within a year, and never to the person who decided first: the table itself refuses that.
create table app.appeals (
  id             uuid primary key default uuidv7(),
  restriction_id uuid not null unique references app.restrictions (id),
  case_id        uuid not null references app.cases (id),
  owner_id       uuid not null references app.accounts (id),
  first_by       uuid not null references app.accounts (id),
  text           text not null check (char_length(text) between 3 and 1000),
  created_at     timestamptz not null default now(),
  due_at         timestamptz not null,
  decided_by     uuid references app.accounts (id),
  decided_at     timestamptz,
  outcome        text check (outcome in ('upheld', 'overturned')),
  check (decided_by <> first_by and decided_by <> owner_id),
  check ((outcome is null) = (decided_by is null))
);
create index appeals_open_idx on app.appeals (due_at) where outcome is null;
create index appeals_case_idx on app.appeals (case_id);
create index appeals_owner_idx on app.appeals (owner_id);
create index appeals_first_idx on app.appeals (first_by);
create index appeals_decided_idx on app.appeals (decided_by);

-- First a warning. Then a strike stops uploads for one week, the next for two, and with the third inside 90 days a person
-- looks at the channel. A strike hangs on the person, the rule and the day, so the same fault in many episodes of one drama
-- is one strike, and deleting the video changes nothing. Only a person gives one.
create table app.strikes (
  id           uuid primary key default uuidv7(),
  account_id   uuid not null references app.accounts (id),
  about        uuid not null,                                              -- the drama, or the thing itself
  rule         text not null,
  day          date not null,
  level        text not null check (level in ('warning', 'strike')),
  by_id        uuid not null references app.accounts (id),
  created_at   timestamptz not null default now(),
  ends_at      timestamptz not null,
  paused_until timestamptz,
  voided_at    timestamptz,
  unique (account_id, about, rule, day)
);
create index strikes_by_idx on app.strikes (by_id);
create table app.strike_cases (
  strike_id uuid not null references app.strikes (id),
  case_id   uuid not null unique references app.cases (id),
  voided_at timestamptz,                                                   -- its appeal was won
  primary key (strike_id, case_id)
);

create function app.give_strike(v app.cases) returns void language plpgsql set search_path = '' as $$
declare
  v_owner uuid := app.owner_of(v.target_kind, v.target_id); v_day date := (now() at time zone 'Asia/Kolkata')::date; v_id uuid; v_n integer; v_first boolean;
  v_about uuid := coalesce((select e.drama_id from app.episodes e where v.target_kind = 'episode' and e.id = v.target_id), v.target_id);
begin
  perform pg_advisory_xact_lock(hashtextextended('strike:' || v_owner, 0));
  select s.id into v_id from app.strikes s where (s.account_id, s.about, s.rule, s.day) = (v_owner, v_about, v.category, v_day) and s.voided_at is null;
  if v_id is null then
    select count(*) = 0, count(*) filter (where s.level = 'strike' and s.created_at > now() - interval '90 days') + 1 into v_first, v_n
      from app.strikes s where s.account_id = v_owner and s.voided_at is null;
    insert into app.strikes (account_id, about, rule, day, level, by_id, ends_at, paused_until) values (v_owner, v_about, v.category, v_day,
        case when v_first then 'warning' else 'strike' end, app.me(), now() + interval '90 days',
        case when v_first then null when v_n = 1 then now() + interval '7 days' else now() + interval '14 days' end)
      on conflict (account_id, about, rule, day) do update set voided_at = null, level = excluded.level, by_id = excluded.by_id, ends_at = excluded.ends_at, paused_until = excluded.paused_until
      returning id into v_id;
    insert into app.notices (owner_id, kind, rule, target_kind, target_id, until)
      select v_owner, s.level, v.category, v.target_kind, v.target_id, s.paused_until from app.strikes s where s.id = v_id;
    if not v_first and v_n >= 3 then perform app.join_case('channel', c.id, app.clock('channel_end')) from app.channels c where c.owner_id = v_owner and not c.held; end if;
  end if;
  insert into app.strike_cases (strike_id, case_id) values (v_id, v.id);
end $$;

-- A decision that no longer stands takes its strike with it, unless another fault of the same strike still does.
create function app.void_strikes(p_case uuid) returns void language plpgsql set search_path = '' as $$
begin
  update app.strike_cases set voided_at = now() where case_id = p_case and voided_at is null;
  update app.strikes s set voided_at = now() where s.voided_at is null and s.id in (select x.strike_id from app.strike_cases x where x.case_id = p_case)
    and not exists (select from app.strike_cases x where x.strike_id = s.id and x.voided_at is null);
end $$;

-- How many files somebody may send in 24 hours: fewer while a strike counts, more with a clean record, none in a pause.
create function app.upload_limit_of(p_account uuid, out per_day integer, out paused_until timestamptz) language plpgsql stable set search_path = '' as $$
begin
  select max(s.paused_until) into paused_until from app.strikes s where s.account_id = p_account and s.voided_at is null and s.paused_until > now();
  if paused_until is not null or app.frozen(p_account) or exists (select from app.channels c where c.owner_id = p_account and c.held) then per_day := 0;
  elsif exists (select from app.strikes s where s.account_id = p_account and s.voided_at is null and s.level = 'strike' and s.ends_at > now()) then per_day := 20;
  elsif exists (select from app.accounts a where a.id = p_account and a.created_at < now() - interval '30 days')
    and exists (select from app.dramas d where d.owner_id = p_account and d.published_at is not null)
    and not exists (select from app.strikes s where s.account_id = p_account and s.voided_at is null and s.ends_at > now()) then per_day := 500;
  else per_day := 100; end if;
end $$;
create function app.upload_limit(out per_day integer, out paused_until timestamptz) language sql stable security definer set search_path = '' as $$
  select * from app.upload_limit_of(app.me()) $$;
create function app.guard_pause() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select l.per_day from app.upload_limit_of(new.owner_id) l) > 0 then return new; end if;
  if session_user = 'app_user' then raise exception 'uploads and releases are paused' using errcode = 'TS008'; end if;
  return null;                                                             -- the worker's release round passes over this one
end $$;
create trigger guard_pause_new before insert on app.dramas for each row when (session_user = 'app_user') execute function app.guard_pause();
create trigger guard_pause before update of state on app.dramas for each row
  when (session_user in ('app_user', 'app_worker') and old.state <> new.state and new.state in ('scheduled', 'published')) execute function app.guard_pause();
create trigger guard_pause before update of state on app.episodes for each row
  when (session_user in ('app_user', 'app_worker') and old.state <> new.state and new.state in ('scheduled', 'published')) execute function app.guard_pause();
create function app.guard_upload() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_most integer := (select l.per_day from app.upload_limit_of(new.owner_id) l);
begin
  if v_most = 0 then raise exception 'uploads and releases are paused' using errcode = 'TS008'; end if;
  if (select count(*) from app.media_assets m where m.owner_id = new.owner_id and m.created_at > now() - interval '24 hours') >= v_most then
    raise exception 'enough uploads for one day' using errcode = 'TS009'; end if;
  return new;
end $$;
create trigger guard_upload before insert on app.media_assets for each row when (session_user = 'app_user') execute function app.guard_upload();

-- One case, one decision, by its owner. What nobody has to wait for is closed at once; a removal stays open to an appeal.
-- Answers the new version; below nothing when the removal waits for a second person.
create function app.case_decide(p_case uuid, p_version integer, p_decision text, p_strike boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare v app.cases := app.staff_case(p_case, p_version); v_claims boolean;
begin
  if v.state <> 'acknowledged' or (v.second_by is null and v.owner_id is distinct from app.me()) or (v.category = 'channel_end' and not app.has_role('senior')) then
    raise exception 'claim the case first' using errcode = 'TS004'; end if;
  if v.second_by is not null and (v.second_by = app.me() or not app.has_role('senior')) then
    raise exception 'another senior says yes or no' using errcode = 'TS004'; end if;
  if p_decision = 'remove' and v.target_kind = 'service' then raise exception 'nothing to remove' using errcode = 'TS004'; end if;
  if p_decision = 'label_ai' and v.target_kind not in ('drama', 'episode') then raise exception 'nothing to label' using errcode = 'TS004'; end if;
  if not app.has_role('senior') and exists (select from app.claim_targets t join app.claims x on x.id = t.claim_id where t.case_id = v.id and t.state = 'open' and x.hard) then
    raise exception 'a senior looks at this claimant' using errcode = 'TS003'; end if;                 -- 0037
  if p_decision = 'remove' and v.rank > 3 and v.second_by is null and app.velocity('takedown', jsonb_build_object('staff', app.me())) > 0 then
    update app.cases set second_by = app.me(), version = version + 1 where id = v.id;
    perform app.log_act('case.second', v.id, v.target_id, p_decision);
    return -(v.version + 1);
  end if;
  update app.cases set state = case when p_decision = 'remove' then 'decided' else 'closed' end, decision = p_decision, decided_at = now(),
    decided_by = app.me(), in_time = now() <= due_at, version = version + 1 where id = v.id;
  v_claims := app.settle_claims(v, p_decision = 'remove');
  if p_decision = 'label_ai' then
    perform app.staff_label(coalesce((select e.drama_id from app.episodes e where v.target_kind = 'episode' and e.id = v.target_id), v.target_id), true, 'report');
  end if;
  if p_decision = 'remove' then
    if not v_claims then perform app.restrict(v.target_kind, v.target_id, 'removal', 'staff', v.category, v.id); end if;
    if v.sealed then perform app.restrict('account', app.owner_of(v.target_kind, v.target_id), 'freeze', 'staff', v.category, v.id); end if;
    if p_strike then perform app.give_strike(v); end if;
  end if;
  perform app.lift(r.id, case when p_decision = 'remove' then 'REPLACED' else 'CLEARED' end) from app.restrictions r where r.case_id = v.id and r.by_id is null;
  perform app.log_act('case.decide', v.id, v.target_id, p_decision || case when p_strike then '+strike' else '' end);
  return v.version + 1;
end $$;

create function app.appeal(p_notice uuid, p_text text) returns uuid language plpgsql security definer set search_path = '' as $$
declare n app.notices; r app.restrictions; v_id uuid;
begin
  select * into n from app.notices where id = p_notice and owner_id = app.me();
  if n.id is null then raise exception 'no such notice' using errcode = 'TS001'; end if;
  select * into r from app.restrictions where id = n.restriction_id for update;                    -- two phones at once
  if n.kind not in ('removed', 'channel_ended') or r.by_id is null or n.created_at < now() - interval '365 days'
     or exists (select from app.appeals a where a.restriction_id = r.id) or exists (select from app.restriction_lifts l where l.restriction_id = r.id) then
    raise exception 'no appeal is open for this' using errcode = 'TS004'; end if;
  insert into app.appeals (restriction_id, case_id, owner_id, first_by, text, due_at) values (r.id, r.case_id, r.owner_id, r.by_id, p_text, now() + interval '7 days') returning id into v_id;
  update app.cases set state = 'appealed', due_at = now() + interval '7 days', version = version + 1 where id = r.case_id and state = 'decided';
  return v_id;
end $$;
-- Open appeals that the caller may decide, the oldest first. Whoever decided first does not see them.
create function app.appeal_list() returns table (id uuid, "caseId" uuid, kind text, "targetId" uuid, category text, "createdAt" timestamptz, "dueAt" timestamptz)
language sql stable security definer set search_path = '' as $$
  select a.id, a.case_id, r.target_kind, r.target_id, c.category, a.created_at, a.due_at
    from app.appeals a join app.restrictions r on r.id = a.restriction_id join app.cases c on c.id = a.case_id
   where a.outcome is null and app.me() not in (a.first_by, a.owner_id) and case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end
   order by a.due_at, a.id limit 100 $$;
create function app.appeal_decide(p_appeal uuid, p_outcome text) returns boolean language plpgsql security definer set search_path = '' as $$
declare a app.appeals; c app.cases;
begin
  select * into a from app.appeals where id = p_appeal for update;
  select * into c from app.cases where id = a.case_id for update;
  if c.id is null or not (case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end) then
    raise exception 'no such appeal' using errcode = 'TS001'; end if;
  if app.me() in (a.first_by, a.owner_id) or exists (select from app.reports r where r.case_id = c.id and r.reporter_id = app.me()) then
    raise exception 'another person decides this' using errcode = 'TS003'; end if;
  if a.outcome is not null then raise exception 'already decided' using errcode = 'TS004'; end if;
  update app.appeals set outcome = p_outcome, decided_by = app.me(), decided_at = now() where id = a.id;
  if p_outcome = 'overturned' then
    perform app.lift(r.id, 'APPEAL') from app.restrictions r where r.id = a.restriction_id or (r.case_id = c.id and r.effect = 'freeze');
    perform app.void_strikes(c.id);
  else
    insert into app.notices (owner_id, kind, rule, target_kind, target_id)
      select a.owner_id, 'appeal_refused', case when c.sealed then 'safety_review' else r.rule end, r.target_kind, r.target_id from app.restrictions r where r.id = a.restriction_id;
  end if;
  update app.cases set state = 'closed', version = version + 1 where id = c.id and state = 'appealed';
  perform app.log_act('appeal.decide', c.id, a.id, p_outcome);
  return true;
end $$;

-- The worker's rounds. A mark that is missing is set; a mark without a reason is only named, because this check never opens
-- anything. The words of a case go 180 days after its decision, unless the law wants them longer.
create function app.check_holds() returns uuid[] language plpgsql security definer set search_path = '' as $$
begin
  perform app.settle_hold(r.target_kind, r.target_id) from app.restrictions r left join app.dramas d on r.target_kind = 'drama' and d.id = r.target_id
      left join app.episodes e on r.target_kind = 'episode' and e.id = r.target_id left join app.channels c on (r.target_kind = 'channel' and c.id = r.target_id) or (r.target_kind = 'account' and c.owner_id = r.target_id)
    where r.effect <> 'freeze' and not coalesce(d.held, e.held, c.held, true) and not exists (select from app.restriction_lifts l where l.restriction_id = r.id);
  perform app.settle_dramas(array(select d.id from app.dramas d join app.channels c on c.id = d.channel_id where not d.held and (c.held or c.state <> 'active')));
  return array(select d.id from app.dramas d join app.channels c on c.id = d.channel_id where d.held and not c.held and c.state = 'active'
    and not exists (select from app.restrictions r where r.target_kind = 'drama' and r.target_id = d.id and r.effect <> 'freeze'
      and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) limit 100);
end $$;
create function app.forget_words(p_now timestamptz) returns integer language plpgsql security definer set search_path = '' as $$
declare v_ids uuid[] := array(select c.id from app.cases c where c.seen is not null and c.state in ('decided', 'closed') and c.decided_at < p_now - interval '180 days'
  and not app.kept_by_law(app.owner_of(c.target_kind, c.target_id), case c.target_kind when 'drama' then c.target_id end, case c.target_kind when 'episode' then c.target_id end) limit 500);
begin
  update app.cases set seen = null where id = any (v_ids);
  update app.reports set text = '', contact = null where case_id = any (v_ids);
  update app.appeals set text = '(erased)' where case_id = any (v_ids);
  return cardinality(v_ids);
end $$;

create policy media_program on app.media_assets for select to owner_migrator using ((select app.by_program()));
alter table app.restrictions      enable row level security; alter table app.restrictions      force row level security;
alter table app.restriction_lifts enable row level security; alter table app.restriction_lifts force row level security;
alter table app.legal_holds       enable row level security; alter table app.legal_holds       force row level security;
alter table app.notices           enable row level security; alter table app.notices           force row level security;
alter table app.appeals           enable row level security; alter table app.appeals           force row level security;
alter table app.strikes           enable row level security; alter table app.strikes           force row level security;
alter table app.strike_cases      enable row level security; alter table app.strike_cases      force row level security;
create policy restrictions_own on app.restrictions for select to app_user using (owner_id = (select app.me()));
create policy lifts_own        on app.restriction_lifts for select to app_user using (exists (select from app.restrictions r where r.id = restriction_id));
create policy notices_own      on app.notices      for select to app_user using (owner_id = (select app.me()));
create policy appeals_own      on app.appeals      for select to app_user using (owner_id = (select app.me()));
create policy strikes_own      on app.strikes      for select to app_user using (account_id = (select app.me()));
create policy strike_cases_own on app.strike_cases for select to app_user using (exists (select from app.strikes s where s.id = strike_id));
do $$ declare t text; f text; begin
  foreach t in array array['restrictions', 'restriction_lifts', 'legal_holds', 'notices', 'appeals', 'strikes', 'strike_cases'] loop
    execute format('create policy %I on app.%I for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()))', t || '_program', t);
    execute format('create policy %I on app.%I for select to app_worker using ((select app.worker_id()) is not null)', t || '_worker', t);
    execute format('grant select on app.%I to app_worker', t);
  end loop;
  foreach f in array array['app.legal_hold(text, uuid, text, date)', 'app.legal_hold_end(uuid)', 'app.restriction_lift(uuid, text)', 'app.undo_hides(uuid[])', 'app.case_files(uuid)',
      'app.case_decide(uuid, integer, text, boolean)', 'app.upload_limit()', 'app.appeal(uuid, text)', 'app.appeal_list()', 'app.appeal_decide(uuid, text)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
end $$;
revoke all on function app.give_strike(app.cases), app.void_strikes(uuid), app.upload_limit_of(uuid), app.guard_pause(), app.guard_upload(), app.check_holds(), app.forget_words(timestamptz) from public;
grant execute on function app.check_holds(), app.forget_words(timestamptz) to app_worker;
-- The owner learns the rule from the notice, never who decided.
grant select (id, target_kind, target_id, owner_id, effect, created_at) on app.restrictions to app_user;
grant select (restriction_id, created_at) on app.restriction_lifts to app_user;
grant select on app.notices, app.strike_cases to app_user;
grant select (id, restriction_id, owner_id, created_at, due_at, decided_at, outcome) on app.appeals to app_user;
grant select (id, account_id, about, rule, level, created_at, ends_at, paused_until, voided_at) on app.strikes to app_user;
select app.make_append_only('app.restrictions');
select app.make_append_only('app.restriction_lifts');
