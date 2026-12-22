-- VD-506 · A guest signs in: the guest's rows move to the account, the newest position wins, a finished episode stays finished.
-- The API has proved the guest by the ticket; the account is the bound actor, never an argument. A second call moves the rest.
create function app.viewer_merge(p_guest uuid) returns integer language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select app.actor_id()); v_cleared timestamptz; v_moved integer;
begin
  if v_me is null or v_me = p_guest then raise exception 'no account to move to' using errcode = '22023'; end if;
  select cleared_at into v_cleared from app.watch_settings where viewer_id = p_guest;
  with gone as (delete from app.watch_state where viewer_id = p_guest returning *),
    moved as (insert into app.watch_state as ws (viewer_id, episode_id, position_ms, finished, removed, seq, seen_at)
      select v_me, episode_id, position_ms, finished, removed, seq, seen_at from gone where v_cleared is null or to_timestamp(seq / 1000.0) > v_cleared
      on conflict (viewer_id, episode_id) do update set finished = ws.finished or excluded.finished,
        position_ms = case when excluded.seq > ws.seq then excluded.position_ms else ws.position_ms end,
        removed = case when excluded.seq > ws.seq then excluded.removed else ws.removed end,
        seq = greatest(ws.seq, excluded.seq), seen_at = greatest(ws.seen_at, excluded.seen_at) returning 1)
  select count(*) into v_moved from moved;
  return v_moved;
end $$;
revoke all on function app.viewer_merge(uuid) from public;
grant execute on function app.viewer_merge(uuid) to app_user;
