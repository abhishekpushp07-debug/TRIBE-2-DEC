revoke select, delete on app.idempotency_keys from app_worker;
drop policy idempotency_sweep_delete on app.idempotency_keys;
drop policy idempotency_sweep_read on app.idempotency_keys;
