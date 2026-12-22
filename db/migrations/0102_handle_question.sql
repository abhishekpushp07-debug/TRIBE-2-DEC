-- VD-107.08 · May the caller have this handle? The same rules as a claim: not reserved, and no other channel holds it or one that
-- looks like it, now or ever (0020). It answers yes or no; which rule said no, and whose handle it is, stays here.
create function app.handle_free(p_handle text) returns boolean language sql stable security definer set search_path = '' as $$
  select not app.handle_reserved(p_handle) and not exists (select from app.handles h where h.look = app.handle_look(p_handle)
    and h.channel_id is distinct from (select c.id from app.channels c where c.owner_id = (select app.me()))) $$;
revoke all on function app.handle_free(text) from public;
grant execute on function app.handle_free(text) to app_user;
