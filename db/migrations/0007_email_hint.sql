-- P007 (Product p060 "Same email, different sign-in identity"): a newly created account may be told that another
-- account already uses its email, so the app can say "We did not join these accounts. Use Find my work". Only a yes or
-- no for the caller's own account; nothing about the other account is returned.
create function app.email_seen_elsewhere(p_account uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v boolean;
begin
  perform set_config('try.auth_op', 'email_hint', true);
  select exists (select 1 from app.accounts me join app.accounts other on other.email = me.email and other.id <> me.id
                  where me.id = p_account and me.email is not null) into v;
  perform set_config('try.auth_op', '', true);
  return v;
end $$;
revoke all on function app.email_seen_elsewhere(uuid) from public;
grant create on schema app to auth_admin;
alter function app.email_seen_elsewhere(uuid) owner to auth_admin;
revoke create on schema app from auth_admin;
grant execute on function app.email_seen_elsewhere(uuid) to app_user;
