-- VD-309.09 (plan 07): when the next drama or episode of the whole platform goes out. A refusal must not say whether something
-- waits behind it, so every refusal ends at this one moment, and none of them stands before the first good answer after it. One
-- that is ten seconds late waits for something else, as in app.next_release(uuid) (0021).
create policy dramas_clock on app.dramas for select to owner_migrator using (state = 'scheduled' and session_user = 'app_user');
create function app.next_release() returns timestamptz language sql stable security definer set search_path = '' as $$
  select least(
    (select min(release_at) from app.dramas where state = 'scheduled' and release_at > now() - interval '10 seconds'),
    (select min(release_at) from app.episodes where state = 'scheduled' and release_at > now() - interval '10 seconds')) $$;
revoke all on function app.next_release() from public;
grant execute on function app.next_release() to app_user;
