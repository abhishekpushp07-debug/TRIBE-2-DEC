-- VD-123.01: the list of phones says which version of the app a phone runs and roughly where it is. Both are what its last sign-in
-- or refresh said: the version as the app names it, the state or city as the edge names it. No address is kept.
alter table app.sessions
  add column app_version text check (app_version ~ '^[A-Za-z0-9_ .()+-]{1,40}$'),
  add column place text check (place ~ '^[A-Za-z .&''()-]{2,60}$');
grant select (app_version, place) on app.sessions to app_user;

-- The bearer alone names its session. A null says nothing new, and a row that says the same already is not written.
create function app.session_about(p_token_hash bytea, p_version text, p_place text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('try.auth_op', 'session_about', true);
  update app.sessions s set app_version = coalesce(p_version, s.app_version), place = coalesce(p_place, s.place)
    where s.token_hash = p_token_hash and s.revoked_at is null
      and (coalesce(p_version, s.app_version), coalesce(p_place, s.place)) is distinct from (s.app_version, s.place);
  perform set_config('try.auth_op', '', true);
end $$;

grant create on schema app to auth_admin;  -- ALTER … OWNER needs it at that moment only
revoke all on function app.session_about(bytea, text, text) from public;
alter function app.session_about(bytea, text, text) owner to auth_admin;
grant execute on function app.session_about(bytea, text, text) to app_user;
revoke create on schema app from auth_admin;
