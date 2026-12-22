drop function app.sweep_expired_commands();
drop policy command_sweep_audit on app.audit_log;
drop policy command_sweep on app.idempotency_keys;
