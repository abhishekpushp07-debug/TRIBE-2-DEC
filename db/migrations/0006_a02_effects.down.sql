drop function app.recovery_transition(uuid, text, text, text);
drop table app.recovery_request_history;
drop index app.audit_log_op_key_idx;
revoke select (id, account_id, state), update (state, decided_at, decided_by, reason_code) on app.recovery_requests from app_worker;
drop policy recovery_worker_decide on app.recovery_requests;
drop policy recovery_worker on app.recovery_requests;
revoke select (id, status) on app.accounts from app_worker;
drop policy accounts_worker_reread on app.accounts;
