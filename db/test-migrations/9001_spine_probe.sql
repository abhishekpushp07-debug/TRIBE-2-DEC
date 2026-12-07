-- TEST-ONLY migration set (db/test-migrations): never part of the production chain. Applied with `migrate up --with-test`
-- to test templates and clones. `_spine_probe` holds the isolation fixtures (P003 A).
create schema _spine_probe;
revoke all on schema _spine_probe from public;
grant usage on schema _spine_probe to app_user;

-- The trusted record of an account's current session epoch. A session bound with an older epoch is denied (REQ-1211).
create table _spine_probe.accounts (
  id            uuid primary key,
  session_epoch bigint not null default 1 check (session_epoch > 0),
  created_at    timestamptz not null default now()
);
alter table _spine_probe.accounts enable row level security;
alter table _spine_probe.accounts force row level security;
create policy accounts_self on _spine_probe.accounts for all to app_user
  using (id = (select app.actor_id()) and session_epoch = (select app.session_epoch()))
  with check (id = (select app.actor_id()));
grant select, insert, update on _spine_probe.accounts to app_user;

create function _spine_probe.epoch_ok() returns boolean
  language sql stable set search_path = '' as $$
  select exists (select 1 from _spine_probe.accounts a where a.id = app.actor_id() and a.session_epoch = app.session_epoch())
$$;
revoke all on function _spine_probe.epoch_ok() from public;
grant execute on function _spine_probe.epoch_ok() to app_user;

create table _spine_probe.notes (
  id         uuid primary key default gen_random_uuid(),
  owner_id   uuid not null references _spine_probe.accounts (id),
  body       text not null,
  state      text not null default 'open' check (state in ('open', 'closed')),
  created_at timestamptz not null default now()
);
create index notes_owner_id_idx on _spine_probe.notes (owner_id);
alter table _spine_probe.notes enable row level security;
alter table _spine_probe.notes force row level security;
create policy notes_owner on _spine_probe.notes for all to app_user
  using (owner_id = (select app.actor_id()) and (select _spine_probe.epoch_ok()))
  with check (owner_id = (select app.actor_id()) and (select _spine_probe.epoch_ok()));
grant select, insert, update, delete on _spine_probe.notes to app_user;
