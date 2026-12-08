-- P005 / D-146 (V-32): the worker sweeps expired idempotency keys. It can see and delete only keys whose replay window
-- has closed (the database's own clock decides), so it can never delete a live key. One audit row per batch.
create policy idempotency_sweep_read on app.idempotency_keys for select to app_worker using (expires_at < now());
create policy idempotency_sweep_delete on app.idempotency_keys for delete to app_worker using (expires_at < now());
grant select, delete on app.idempotency_keys to app_worker;
