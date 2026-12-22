-- The predecessor already enables and forces row security. Preserve it and every grant.
drop policy request_scope on app.recovery_requests;
drop policy request_scope on app.sessions;
drop policy request_scope on app.accounts;
drop policy retain_epoch on app.session_epochs;
drop policy request_scope on app.session_epochs;
