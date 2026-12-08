-- TEST-ONLY. Effects written by probe consumers (one per op key), and the worker's job-scoped access to the probe notes
-- for the re-read (K) and backfill (REQ-1317) probes.
create table _spine_probe.effects (
  id         uuid primary key default gen_random_uuid(),
  op_key     text not null unique,
  kind       text not null check (kind in ('delivered', 'applied', 'charged')),
  subject_id uuid,
  created_at timestamptz not null default now()
);
alter table _spine_probe.effects enable row level security;
alter table _spine_probe.effects force row level security;
create policy effects_worker on _spine_probe.effects for all to app_worker
  using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant usage on schema _spine_probe to app_worker;
grant select, insert on _spine_probe.effects to app_worker;
alter table _spine_probe.notes add column body_chars integer check (body_chars >= 0);
create policy notes_worker_jobs on _spine_probe.notes for all to app_worker
  using ((select app.job_kind()) in ('probe.deliver', 'backfill.notes_body_chars'))
  with check ((select app.job_kind()) = 'backfill.notes_body_chars');
grant select, update (body_chars) on _spine_probe.notes to app_worker;
