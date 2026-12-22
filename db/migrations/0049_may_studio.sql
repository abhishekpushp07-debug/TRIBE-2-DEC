-- A stand-in, so that the Studio's seats can start: VD-623 (0045 to 0047) builds the team, its table of rights and this function.
-- Until then the owner of a channel may do everything there and nobody else anything. The join of VD-623 deletes this file and its
-- down file; it cannot forget them, because the function would then be made twice.
create function app.may_studio(p_channel uuid, p_wanted text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from app.channels c where c.id = p_channel and c.owner_id = (select app.me()))
    and p_wanted in ('read', 'numbers', 'captions', 'edit', 'upload', 'cancel', 'release', 'comments', 'notices', 'delete', 'channel', 'sell', 'codes', 'earnings', 'originals', 'team') $$;
revoke all on function app.may_studio(uuid, text) from public;
grant execute on function app.may_studio(uuid, text) to app_user;
