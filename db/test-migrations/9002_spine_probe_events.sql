-- TEST-ONLY. An append-only probe table (money-shaped: bigint paise plus currency) for O and the type lint.
create table _spine_probe.events (
  id           uuid primary key default gen_random_uuid(),
  owner_id     uuid not null references _spine_probe.accounts (id),
  kind         text not null check (kind in ('created', 'paid')),
  amount_paise bigint not null default 0 check (amount_paise >= 0),
  currency     text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  created_at   timestamptz not null default now()
);
create index events_owner_id_idx on _spine_probe.events (owner_id);
alter table _spine_probe.events enable row level security;
alter table _spine_probe.events force row level security;
create policy events_owner on _spine_probe.events for all to app_user
  using (owner_id = (select app.actor_id()) and (select _spine_probe.epoch_ok()))
  with check (owner_id = (select app.actor_id()) and (select _spine_probe.epoch_ok()));
grant select, insert on _spine_probe.events to app_user;
select app.make_append_only('_spine_probe.events');
