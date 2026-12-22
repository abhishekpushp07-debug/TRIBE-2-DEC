-- P003-A.B. Run once on a fresh cluster as its provisioner, with error-stop enabled.
-- Issue credentials separately. Any existing name aborts this transaction.
begin;
create role app_user login noinherit;
create role owner_migrator login noinherit;

-- Only the migration job can assume ownership roles. The API gets no memberships.
create role auth_admin nologin noinherit;
create role epoch_admin nologin noinherit;
-- Account migrations alter functions owned by auth_admin.
grant auth_admin to owner_migrator
  with admin false, inherit true, set true;
grant epoch_admin to owner_migrator
  with admin false, inherit false, set true;

-- Older numbered migrations name these grantees. No worker logs in on a new install.
create role app_worker nologin noinherit;
create role app_guest nologin noinherit;
create role app_staff nologin noinherit;
commit;
