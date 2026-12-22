-- VD phase 7 · Safety, part 2: restrictions and what a decision does.
-- One row per reason, and one lift row that ends that reason alone. held is worked out from them, never written by hand.
create table app.restrictions (
  id          uuid primary key default uuidv7(),
  target_kind text not null check (target_kind in ('drama', 'episode', 'channel', 'comment', 'account')),
  target_id   uuid not null,
  owner_id    uuid references app.accounts (id),                           -- whose thing it is
  effect      text not null check (effect in ('hold', 'removal')),         -- until a person has looked, or decided
  source      text not null check (source in ('report', 'staff', 'match', 'strikes', 'deletion')),
  rule        text not null check (rule ~ '^[a-z][a-z_]{2,29}$'),
  case_id     uuid references app.cases (id),
  by_id       uuid references app.accounts (id),                           -- the staff member; null: a machine or the owner's own request
  created_at  timestamptz not null default now()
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
  select exists (select from app.restrictions r where r.target_kind = p_kind and r.target_id = p_id
    and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) $$;
revoke all on function app.restricted(text, uuid) from public;
grant execute on function app.restricted(text, uuid) to app_worker;

-- A channel hides with everything under it. Its public row goes too.
alter table app.channels add column held boolean not null default false;
drop policy channels_public on app.channels;
create policy channels_public on app.channels for select to app_user using (state = 'active' and not held);
create policy dramas_free_channel on app.dramas as restrictive for insert to app_user
  with check (exists (select from app.channels c where c.id = channel_id and not c.held));
-- What is held is evidence: its owner cannot destroy it, a draft that was never released included.
create policy dramas_sealed on app.dramas as restrictive for delete to app_user using (not held);
create policy episodes_sealed on app.episodes as restrictive for delete to app_user using (not held);

-- Writes held again from the rows. Each step locks first and then reads, so a lift and a new reason that race each other
-- always end with what is true. The purge event follows from held itself (0024), so it cannot be forgotten or doubled.
create function app.settle_dramas(p_dramas uuid[]) returns void language plpgsql set search_path = '' as $$
begin
  perform from app.dramas where id = any (p_dramas) order by id for update;
  update app.dramas d set held = t.held from (
    select x.id, c.held or c.state <> 'active' or app.restricted('drama', x.id) as held
      from app.dramas x join app.channels c on c.id = x.channel_id where x.id = any (p_dramas)) t
   where d.id = t.id and d.held <> t.held;
end $$;
create function app.settle_hold(p_kind text, p_id uuid) returns void language plpgsql set search_path = '' as $$
declare v_channel uuid;
begin
  case p_kind
    when 'episode' then
      perform from app.episodes where id = p_id for update;
      update app.episodes set held = app.restricted('episode', p_id) where id = p_id and held <> app.restricted('episode', p_id);
    when 'drama' then perform app.settle_dramas(array[p_id]);
    when 'channel', 'account' then
      select id into v_channel from app.channels where case p_kind when 'channel' then id else owner_id end = p_id for update;
      update app.channels c set held = t.held from (select app.restricted('channel', x.id) or app.restricted('account', x.owner_id) as held
        from app.channels x where x.id = v_channel) t where c.id = v_channel and c.held <> t.held;
      perform app.settle_dramas(array(select id from app.dramas where channel_id = v_channel));
    else null;                                                               -- comments: their own table asks app.restricted()
  end case;
end $$;
create function app.restriction_changed() returns trigger language plpgsql security definer set search_path = '' as $$
declare v app.restrictions;
begin
  if tg_table_name = 'restrictions' then v := new; else select * into v from app.restrictions where id = new.restriction_id; end if;
  perform app.settle_hold(v.target_kind, v.target_id);
  return null;
end $$;
create trigger restriction_changed after insert on app.restrictions for each row execute function app.restriction_changed();
create trigger restriction_changed after insert on app.restriction_lifts for each row execute function app.restriction_changed();
create function app.channel_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform app.settle_dramas(array(select id from app.dramas where channel_id = new.id)); return null; end $$;
create trigger channel_changed after update of state on app.channels for each row when (old.state <> new.state) execute function app.channel_changed();

create function app.restrict(p_kind text, p_id uuid, p_effect text, p_source text, p_rule text, p_case uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_owner uuid := app.owner_of(p_kind, p_id); v_id uuid;
begin
  if v_owner is null then raise exception 'no such target' using errcode = 'TS001'; end if;
  insert into app.restrictions (target_kind, target_id, owner_id, effect, source, rule, case_id, by_id)
    values (p_kind, p_id, v_owner, p_effect, p_source, p_rule, p_case, case when p_source = 'staff' then app.me() end) returning id into v_id;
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
create function app.hide_first(p_kind text, p_id uuid, p_category text, p_keys jsonb) returns void language plpgsql set search_path = '' as $$
declare v_case uuid;
begin
  if p_kind = 'service' then return; end if;
  if exists (select from app.cases c where c.target_kind = p_kind and c.target_id = p_id and c.category = p_category and c.decision = 'no_breach') then return; end if;
  select c.id into strict v_case from app.cases c where c.target_kind = p_kind and c.target_id = p_id and c.state in ('open', 'acknowledged');
  if exists (select from app.restrictions r where r.case_id = v_case and r.source = 'report') or app.velocity('hide_first', p_keys) > 0 then return; end if;
  perform app.restrict(p_kind, p_id, 'hold', 'report', p_category, v_case);
end $$;
revoke all on function app.hide_first(text, uuid, text, jsonb) from public;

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
  perform app.audit('legal_hold.set', v_id::text, jsonb_build_object('kind', p_kind, 'target', p_id));
  return v_id;
end $$;
create function app.legal_hold_end(p_id uuid) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_role('admin') then raise exception 'admins only' using errcode = 'TS003'; end if;
  update app.legal_holds set ended_at = now() where id = p_id and ended_at is null;
  if not found then raise exception 'no such hold' using errcode = 'TS001'; end if;
  perform app.audit('legal_hold.end', p_id::text);
  return true;
end $$;
create function app.restriction_lift(p_id uuid, p_why text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_role('senior') then raise exception 'seniors only' using errcode = 'TS003'; end if;
  if not exists (select from app.restrictions r where r.id = p_id and r.source <> 'deletion') then raise exception 'no such restriction' using errcode = 'TS001'; end if;
  if not app.lift(p_id, p_why) then raise exception 'already lifted' using errcode = 'TS004'; end if;
  perform app.audit('restriction.lift', p_id::text, jsonb_build_object('why', p_why));
  return true;
end $$;
-- The sealed copy: the files of a case, for the staff who may read that case.
create function app.case_files(p_case uuid) returns table (id uuid, kind text, episode_id uuid, state text, sha256 text, object_key text, package text)
language plpgsql security definer set search_path = '' as $$
declare v app.cases;
begin
  select * into v from app.cases c where c.id = p_case and case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end;
  if v.id is null then raise exception 'no such case' using errcode = 'TS001'; end if;
  perform app.audit('case.files', p_case::text);
  return query select a.id, a.kind, a.episode_id, a.state, a.sha256, a.object_key, a.package from app.media_assets a
    where v.target_id = case v.target_kind when 'episode' then a.episode_id when 'drama' then a.drama_id when 'account' then a.owner_id
      when 'channel' then (select d.channel_id from app.dramas d where d.id = a.drama_id) end order by a.created_at limit 500;
end $$;

-- One case, one decision, by its owner. What nobody has to wait for is closed at once; a removal stays open to an appeal.
create function app.case_decide(p_case uuid, p_version integer, p_decision text, p_strike boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare v app.cases := app.staff_case(p_case, p_version);
begin
  if v.state <> 'acknowledged' or v.owner_id is distinct from app.me() then raise exception 'claim the case first' using errcode = 'TS004'; end if;
  if p_decision = 'remove' and v.target_kind = 'service' then raise exception 'nothing to remove' using errcode = 'TS004'; end if;
  update app.cases set state = case when p_decision = 'remove' then 'decided' else 'closed' end, decision = p_decision, decided_at = now(),
    decided_by = app.me(), in_time = now() <= due_at, version = version + 1 where id = v.id;
  if p_decision = 'remove' then perform app.restrict(v.target_kind, v.target_id, 'removal', 'staff', v.category, v.id); end if;
  perform app.lift(r.id, case when p_decision = 'remove' then 'REPLACED' else 'CLEARED' end) from app.restrictions r where r.case_id = v.id and r.effect = 'hold';
  perform app.audit('case.decide', v.id::text, jsonb_build_object('decision', p_decision, 'strike', p_strike));
  return v.version + 1;
end $$;

create policy media_program on app.media_assets for select to owner_migrator using ((select app.by_program()));
alter table app.restrictions      enable row level security; alter table app.restrictions      force row level security;
alter table app.restriction_lifts enable row level security; alter table app.restriction_lifts force row level security;
alter table app.legal_holds       enable row level security; alter table app.legal_holds       force row level security;
create policy restrictions_own on app.restrictions for select to app_user using (owner_id = (select app.me()));
do $$ declare t text; f text; begin
  foreach t in array array['restrictions', 'restriction_lifts', 'legal_holds'] loop
    execute format('create policy %I on app.%I for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()))', t || '_program', t);
    execute format('create policy %I on app.%I for select to app_worker using ((select app.worker_id()) is not null)', t || '_worker', t);
  end loop;
  foreach f in array array['app.legal_hold(text, uuid, text, date)', 'app.legal_hold_end(uuid)', 'app.restriction_lift(uuid, text)', 'app.case_files(uuid)',
      'app.case_decide(uuid, integer, text, boolean)'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
end $$;
-- The owner learns the rule from the notice, never who decided.
grant select (id, target_kind, target_id, owner_id, effect, created_at) on app.restrictions to app_user;
grant select on app.restrictions, app.restriction_lifts, app.legal_holds to app_worker;
select app.make_append_only('app.restrictions');
select app.make_append_only('app.restriction_lifts');
