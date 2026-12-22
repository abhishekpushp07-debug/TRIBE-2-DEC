-- P003-A.G. The API must satisfy this boundary in addition to any feature policy.
-- Bind the two settings inside the server's validated request transaction only.
alter table app.session_epochs enable row level security;
alter table app.session_epochs force row level security;
create policy request_scope on app.session_epochs as restrictive for all to app_user
  using (
    actor_id = (
      select case when current_setting('try.actor_id', true) collate "C"
        ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
        then current_setting('try.actor_id', true)::uuid end
    )
    and epoch > 0
    and epoch::text collate "C" = (select current_setting('try.session_epoch', true))
  )
  with check (false);
-- Only the trusted account routines may establish or retire an epoch.
create policy retain_epoch on app.session_epochs as restrictive for delete to app_user
  using (false);

-- The epoch table has a single key per actor. A missing or stale binding returns NULL.
-- Keep each owner lookup independent of the outer row so it runs once per statement.
alter table app.accounts enable row level security;
alter table app.accounts force row level security;
create policy request_scope on app.accounts as restrictive for all to app_user
  using (id = (select actor_id from app.session_epochs))
  with check (id = (select actor_id from app.session_epochs));

alter table app.sessions enable row level security;
alter table app.sessions force row level security;
create policy request_scope on app.sessions as restrictive for all to app_user
  using (account_id = (select actor_id from app.session_epochs))
  with check (account_id = (select actor_id from app.session_epochs));

alter table app.recovery_requests enable row level security;
alter table app.recovery_requests force row level security;
create policy request_scope on app.recovery_requests as restrictive for all to app_user
  using (account_id = (select actor_id from app.session_epochs))
  with check (account_id = (select actor_id from app.session_epochs));
