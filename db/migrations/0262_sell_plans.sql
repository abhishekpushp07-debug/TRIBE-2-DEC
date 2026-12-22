-- VD-619 · What a creator would ask for a drama, and what a payment opens. No money moves by any of it.

-- The right of a channel's team, asked about one of its dramas.
create function app.may_drama(p_drama uuid, p_wanted text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from app.dramas d where d.id = p_drama and app.may_studio(d.channel_id, p_wanted)) $$;

-- Every save is a version of its own. The newest one counts; the others say what counted on any past day.
create table app.sell_plans (
  id           uuid primary key default uuidv7(),
  drama_id     uuid not null references app.dramas (id) on delete cascade,  -- only a drama that never went out can be deleted
  version      integer not null,
  from_episode integer not null check (from_episode between 6 and 500),     -- the first locked one: 1 to 5 are free for everybody, always
  block_size   integer check (block_size between 1 and 500),                -- null: the drama as a whole
  price_paise  bigint not null check (price_paise between 100 and 200000 and price_paise % 100 = 0), -- a wish, for the drama or for each block
  currency     text not null default 'INR' check (currency = 'INR'),
  access_days  integer check (access_days between 1 and 365),               -- null: for good
  state        text not null default 'planned' check (state in ('planned', 'on', 'off')),
  created_at   timestamptz not null,
  unique (drama_id, version)
);

-- A plan that is on can only be switched off. A switch keeps the terms that were saved before it, and going on it puts the wall of
-- the drama where the plan says; an episode that was free once stops it there (0020). One change of a drama at a time.
create function app.save_plan() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_last app.sell_plans;
begin
  if not app.may_drama(new.drama_id, 'sell') then raise exception 'not the creator' using errcode = '42501'; end if;
  perform from app.dramas d where d.id = new.drama_id for no key update;
  select * into v_last from app.sell_plans p where p.drama_id = new.drama_id order by p.version desc limit 1;
  if (new.state = 'off') <> coalesce(v_last.state = 'on', false) or (new.state = 'on' and v_last.id is null) then
    raise exception 'the plan is not in that state' using errcode = 'TR005';
  end if;
  if new.state <> 'planned' then
    new.from_episode := v_last.from_episode;
    new.block_size := v_last.block_size;
    new.price_paise := v_last.price_paise;
    new.access_days := v_last.access_days;
  end if;
  if new.state = 'on' then
    update app.dramas set free_episodes = new.from_episode - 1 where id = new.drama_id and free_episodes <> new.from_episode - 1;
  end if;
  new.version := coalesce(v_last.version, 0) + 1;
  new.created_at := greatest(clock_timestamp(), v_last.created_at + interval '1 microsecond');
  return new;
end $$;
create trigger save_plan before insert on app.sell_plans for each row execute function app.save_plan();

-- While a plan is on, the number of free episodes is the plan's.
create function app.hold_wall() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select p.state = 'on' from app.sell_plans p where p.drama_id = new.id order by p.version desc limit 1) then
    raise exception 'the plan is on' using errcode = 'TR005';
  end if;
  return new;
end $$;
create trigger hold_wall before update of free_episodes on app.dramas for each row
  when (old.free_episodes <> new.free_episodes) execute function app.hold_wall();

-- What a viewer is about to pay for, with the terms of that moment. Its grant alone says that it was paid.
create table app.sell_orders (
  id          uuid primary key default gen_random_uuid(),
  account_id  uuid not null references app.accounts (id) on delete cascade,
  drama_id    uuid not null references app.dramas (id),
  version     integer not null,
  price_paise bigint not null,
  currency    text not null,
  access_days integer,
  created_at  timestamptz not null default now()
);
create index sell_orders_account_idx on app.sell_orders (account_id);
create index sell_orders_drama_idx on app.sell_orders (drama_id);

-- Only a drama whose creator switched its plan on, as a whole, and only to somebody who cannot watch it already. A block has no
-- order yet: a grant is for a drama or for one episode.
create function app.place_order(p_drama uuid) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_me uuid := app.me(); v_owner uuid; v_plan app.sell_plans; v_order uuid;
begin
  select d.owner_id into v_owner from app.dramas d where d.id = p_drama and d.state = 'published' and not d.held;
  if v_owner is null or v_me is null then raise exception 'no such drama' using errcode = 'TS001'; end if;
  select * into v_plan from app.sell_plans p where p.drama_id = p_drama order by p.version desc limit 1;
  if v_plan.state is distinct from 'on' or v_plan.block_size is not null or v_owner = v_me
    or exists (select from app.grants g where g.account_id = v_me and g.drama_id = p_drama and g.episode_id is null
      and g.revoked_at is null and (g.valid_until is null or g.valid_until > now())) then
    raise exception 'not for sale' using errcode = 'TR005';
  end if;
  insert into app.sell_orders (account_id, drama_id, version, price_paise, currency, access_days)
    values (v_me, p_drama, v_plan.version, v_plan.price_paise, v_plan.currency, v_plan.access_days) returning id into v_order;
  return v_order;
end $$;

-- What one message of the supplier gives or takes back. It is read from the inbox, which has just accepted it, so a caller says
-- nothing of its own here. A message can come twice, late or before an earlier one: money that went back stays back. False: it
-- names no order of ours.
create function app.apply_payment(p_channel text, p_merchant text, p_event text, out gave boolean) language plpgsql security definer set search_path = '' as $$
declare v_said jsonb; v_order app.sell_orders;
begin
  select i.payload into v_said from app.provider_inbox i
    where i.channel = p_channel and i.merchant = p_merchant and i.event_id = p_event and i.state = 'accepted' and i.pending_since is not null;
  if v_said ->> 'ref' ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    select * into v_order from app.sell_orders o where o.id = (v_said ->> 'ref')::uuid;
  end if;
  gave := v_order.id is not null;
  if gave and v_said ->> 'kind' in ('paid', 'refunded') then
    insert into app.grants as g (account_id, drama_id, source, source_key, plan_version, valid_until, revoked_at, why)
      values (v_order.account_id, v_order.drama_id, 'purchase', v_order.id::text, v_order.version::text,
        now() + make_interval(days => v_order.access_days), case v_said ->> 'kind' when 'refunded' then now() end, v_said ->> 'kind')
      on conflict (source, source_key) do update set revoked_at = excluded.revoked_at, why = excluded.why
        where excluded.revoked_at is not null and g.revoked_at is null;
  end if;
end $$;

do $$ declare t text; begin
  foreach t in array array['sell_plans', 'sell_orders'] loop
    execute format('alter table app.%I enable row level security, force row level security', t);
    -- The functions above, and the ones of 0039 that export and erase.
    execute format('create policy %I on app.%I for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()))', t || '_erase', t);
    execute format('create policy %I on app.%I for select to app_worker using ((select app.worker_id()) is not null)', t || '_worker', t);
    execute format('grant select on app.%I to app_worker', t);
  end loop;
end $$;
create policy sell_orders_own on app.sell_orders for select to app_user using (account_id = (select app.me()));
grant select on app.sell_orders to app_user;
create policy sell_plans_read on app.sell_plans for select to app_user using (app.may_drama(drama_id, 'sell'));
create policy sell_plans_save on app.sell_plans for insert to app_user with check (app.may_drama(drama_id, 'sell'));
grant select, insert (drama_id, from_episode, block_size, price_paise, access_days, state) on app.sell_plans to app_user;
select app.make_append_only('app.sell_plans');
revoke all on function app.may_drama(uuid, text), app.save_plan(), app.hold_wall(), app.place_order(uuid), app.apply_payment(text, text, text) from public;
grant execute on function app.may_drama(uuid, text), app.place_order(uuid), app.apply_payment(text, text, text) to app_user;

alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, why, label, takes) values
  ('sell_plans', 'drama_id in (select x.id from app.dramas x where x.owner_id = $1)', null, 'numbers only: what was asked for a drama on any day',
    'Sell plans / बेचने की योजना', 'drama_id, version, from_episode, block_size, price_paise, currency, access_days, state, created_at'),
  ('sell_orders', 'account_id = $1', 0, 'orders of a stand-in: no money moved', 'Orders / ऑर्डर', 'drama_id, version, created_at');
alter table app.data_map force row level security;
