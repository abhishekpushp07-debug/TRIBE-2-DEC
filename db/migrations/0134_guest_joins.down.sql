-- The functions as they stood in 0019 and 0025. What joined stays joined.
drop function app.viewer_merge(uuid, uuid[], bigint[]);
create function app.viewer_merge(p_guest uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select app.actor_id()); v_now bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint; v_moved integer;
begin
  if v_me is null or v_me = p_guest then raise exception 'no account to move to' using errcode = '22023'; end if;
  if exists (select from app.watch_spans where viewer_id = v_me and kind = 'pause' and from_ms <= v_now and until_ms > v_now)
    and not exists (select from app.watch_joins where guest_id = p_guest and account_id <> v_me) then return '{"moved": 0, "state": "paused"}'; end if;
  insert into app.watch_joins as j values (p_guest, v_me, v_now) on conflict (guest_id) do update set joined_ms = excluded.joined_ms where j.account_id = v_me;
  if not found then return '{"moved": 0, "state": "taken"}'; end if;
  with gone as (delete from app.watch_state where viewer_id = p_guest returning *),
    moved as (insert into app.watch_state as ws (viewer_id, episode_id, position_ms, finished, seq, seen_at)
      select v_me, episode_id, position_ms, finished, seq, seen_at from gone g
        where not exists (select from app.watch_spans s where s.viewer_id = v_me
          and g.seq >= s.from_ms and g.seq < s.until_ms and (s.episodes is null or g.episode_id = any (s.episodes)))
        order by episode_id
      on conflict (viewer_id, episode_id) do update set finished = ws.finished or excluded.finished,
        position_ms = case when excluded.seq > ws.seq then excluded.position_ms else ws.position_ms end,
        seq = greatest(ws.seq, excluded.seq), seen_at = greatest(ws.seen_at, excluded.seen_at) returning 1)
  select count(*) into v_moved from moved;
  -- What the guest paused, cleared or removed stays so for records that are still on their way.
  update app.watch_spans set viewer_id = v_me, until_ms = least(until_ms, v_now) where viewer_id = p_guest;
  return jsonb_build_object('moved', v_moved, 'state', 'joined');
end $$;
revoke all on function app.viewer_merge(uuid) from public;
grant execute on function app.viewer_merge(uuid) to app_user;
create or replace function app.beacons(p_viewer uuid[], p_episode uuid[], p_id uuid[], p_ms bigint[], p_play bigint[], p_watched integer[], p_played integer[],
  p_from integer[], p_to integer[], p_start integer[], p_stall integer[], p_quality smallint[], p_cover smallint[], p_source text[], p_first text[],
  p_outcome text[], p_share text[], p_region text[], p_app text[], p_net text[], p_phone text[], p_supplier text[], p_counted boolean[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_counted bigint := (extract(epoch from now()) * 1000)::bigint - 604800000;
begin
  if cardinality(p_id) > 5000 then raise exception 'batch too large' using errcode = '22023'; end if;
  for i in 1..2 loop
    begin
      with x as materialized (
          select r.*, coalesce(j.account_id, r.sender) as v from unnest(p_viewer, p_episode, p_id, p_ms, p_play, p_watched, p_played, p_from, p_to, p_start,
              p_stall, p_quality, p_cover, p_source, p_first, p_outcome, p_share, p_region, p_app, p_net, p_phone, p_supplier, p_counted)
              as r(sender, e, id, ms, play, watched, played, f, t, start, stall, quality, cover, source, first, outcome, share, region, app, net, phone, supplier, counted)
            left join app.watch_joins j on j.guest_id = r.sender and r.ms <= j.joined_ms),
        m as materialized (
          select x.*, s.paused from x left join lateral (select bool_or(p.kind = 'pause') as paused from app.watch_spans p
            where p.viewer_id = x.v and x.ms >= p.from_ms and x.ms < p.until_ms and (p.episodes is null or x.e = any (p.episodes))) s on true),
        raw as (insert into app.watch_events (happened, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, start_ms, stall_ms, quality,
              cover, source, first, outcome, share, region, app, net, phone, supplier)
          select to_timestamp(ms / 1000.0), id, case when paused then app.day_code(sender, app.india_day(ms)) else sender end, e, play, watched, played,
              f, t, start, stall, quality, cover, source, first, outcome, share, region, app, net, phone, supplier
            from m where ms > v_counted and counted and not ((paused is true or v <> sender) and exists (select from app.episodes o where o.id = e and o.owner_id = v)))
      insert into app.watch_state as ws (viewer_id, episode_id, position_ms, finished, seq)
        select distinct on (v, e) v, e, t, outcome = 'finished', ms from m where paused is null and outcome <> 'failed' order by v, e, ms desc
        on conflict (viewer_id, episode_id) do update
          set position_ms = excluded.position_ms, finished = ws.finished or excluded.finished, seq = excluded.seq, seen_at = now()
          where excluded.seq > ws.seq;
      exit;
    exception when check_violation then if i = 2 then raise; end if;       -- the day got its partition while this batch waited
    end;
  end loop;
end $$;
create or replace function app.watch_name(p_viewer uuid, p_ms bigint) returns uuid language sql volatile set search_path = '' as $$
  select case when exists (select from app.watch_spans s where s.kind = 'pause' and p_ms >= s.from_ms and p_ms < s.until_ms
        and s.viewer_id = coalesce((select account_id from app.watch_joins where guest_id = p_viewer and p_ms <= joined_ms), p_viewer))
      then app.day_code(p_viewer, app.india_day(p_ms)) else p_viewer end $$;
