-- Two people who are apart. A block is open to its owner only (0032), so this narrow answer names the channels whose dramas the
-- caller's own feed leaves out, because their owner blocked him or he blocked them, and never says which of the two it was.
create function app.apart() returns setof uuid language sql stable security definer set search_path = '' as $$
  select c.id from app.channels c where c.owner_id in (
    select account_id from app.blocks where owner_id = (select app.me())
    union all select owner_id from app.blocks where account_id = (select app.me())) $$;
revoke all on function app.apart() from public;
grant execute on function app.apart() to app_user;
