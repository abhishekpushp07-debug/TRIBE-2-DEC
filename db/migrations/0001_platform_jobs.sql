-- P002: the platform job queue and worker heartbeats (no business tables).
-- No user, campus, work or money data lives here, so row security is not needed yet (DIAMOND-RULES §3 scope).
create schema if not exists platform;
create table platform.jobs (
  id          bigserial primary key,
  kind        text not null check (length(kind) between 1 and 64),
  payload     jsonb not null default '{}'::jsonb,
  state       text not null default 'queued' check (state in ('queued', 'leased', 'done', 'failed')),
  leased_by   text,
  lease_until timestamptz,
  attempts    integer not null default 0 check (attempts >= 0),
  run_after   timestamptz not null default now(),
  created_at  timestamptz not null default now(),
  done_at     timestamptz,
  check ((state = 'leased') = (leased_by is not null and lease_until is not null))
);
create index jobs_claim_idx on platform.jobs (state, run_after, id);
create table platform.worker_heartbeats (
  worker_id text primary key,
  seen_at   timestamptz not null default now(),
  state     text not null check (state in ('running', 'draining', 'stopped'))
);
-- lint:allow id-type platform.jobs.id (bigserial keeps queue order; not personal data)
