-- P003-A.B. Run once on a fresh cluster as its provisioner, with error-stop enabled.
-- Issue credentials separately. Any existing name aborts this transaction.
begin;
create role app_user login noinherit;
create role owner_migrator login noinherit;
-- D-242 amends D-235: the video worker logs in. It owns nothing, inherits nothing and holds only what migrations grant.
create role app_worker login noinherit;

-- The same limits as scripts/pg-bootstrap.sh; db/test/roles.test.mjs compares the two.
-- A little under the API's own limit for a query (DB_QUERY_TIMEOUT_MS): the server stops first, so a connection that a slow query
-- holds goes back to its pool and is not opened a second time.
alter role app_user set statement_timeout = '900ms';
alter role app_user set idle_in_transaction_session_timeout = '10s';
alter role app_worker set statement_timeout = '30s';
alter role app_worker set idle_in_transaction_session_timeout = '30s';
alter role owner_migrator set lock_timeout = '5s';

-- Only the migration job can assume ownership roles.
create role auth_admin nologin noinherit;
create role epoch_admin nologin noinherit;
-- Account migrations alter functions owned by auth_admin.
grant auth_admin to owner_migrator
  with admin false, inherit true, set true;
grant epoch_admin to owner_migrator
  with admin false, inherit false, set true;

-- Older numbered migrations name these grantees.
create role app_guest nologin noinherit;
create role app_staff nologin noinherit;
-- Staff work comes through the API's own login. It holds nothing of the staff role until one transaction, after a strict staff
-- session, says "set local role app_staff"; the rows then still ask for that session. A login for staff programs comes with ruling 31.
grant app_staff to app_user with admin false, inherit false, set true;
commit;
