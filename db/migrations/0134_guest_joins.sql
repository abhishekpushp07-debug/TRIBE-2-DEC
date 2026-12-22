-- VD-506 · A guest signs in: what he watched and saved is the account's from then on, once.
-- In place of app.beacons() and app.watch_name() of 0019 and app.viewer_merge() of 0025.

-- What a guest paused, cleared or removed stays under his own id. It holds for his records, however late they come, and hides
-- nothing that the account watched itself; the spans of the account hold for them too. A record counts under the name of its
-- sender, whatever the account paused: sent once before the join and once after it, it is known again.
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
          select x.*, s.paused from x left join lateral (select bool_or(p.kind = 'pause' and p.viewer_id = x.sender) as paused from app.watch_spans p
            where p.viewer_id in (x.sender, x.v) and x.ms >= p.from_ms and x.ms < p.until_ms and (p.episodes is null or x.e = any (p.episodes))) s on true),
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
  select case when exists (select from app.watch_spans s where s.viewer_id = p_viewer and s.kind = 'pause' and p_ms >= s.from_ms and p_ms < s.until_ms)
      then app.day_code(p_viewer, app.india_day(p_ms)) else p_viewer end $$;

-- The API has proved the guest by the ticket; the account is the bound actor, never an argument. The first account that joins a guest
-- keeps him: anyone else moves nothing ("taken"). All that is there then was his, also what comes in while this runs; the moment is
-- written down at the end and stays, so what somebody watches later under the same ticket is not the account's. My list is taken at
-- that moment and never again, or a repeated call would bring back what the account has thrown out since; places follow whenever
-- they come.
drop function app.viewer_merge(uuid);
create function app.viewer_merge(p_guest uuid, p_dramas uuid[] default '{}', p_saved bigint[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_me uuid := (select app.actor_id()); v_joined bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint; v_last bigint := 0;
  v_first boolean; v_paused boolean; v_places app.watch_state[]; v_moved uuid[] := '{}';
begin
  if v_me is null or v_me = p_guest then raise exception 'no account to move to' using errcode = '22023'; end if;
  insert into app.watch_joins as j values (p_guest, v_me, v_joined)
    on conflict (guest_id) do update set joined_ms = j.joined_ms where j.account_id = v_me returning j.joined_ms, old.guest_id is null into v_joined, v_first;
  if not found then return '{"moved": 0, "listed": 0, "state": "taken"}'; end if;
  v_paused := exists (select from app.watch_spans where viewer_id = v_me and kind = 'pause' and from_ms <= v_joined and until_ms > v_joined);
  if v_first then
    -- The lock of 0031, taken before the list is read: the room counted here is still there at the insert. The last entry goes in
    -- first, because each goes on top. What the account has keeps its place; what was never released is left out.
    perform pg_advisory_xact_lock(hashtextextended(v_me::text, 31));
    with sent as (select drama, min(n) as n, to_timestamp(min(ms) / 1000.0) as day from unnest(p_dramas, p_saved) with ordinality as t(drama, ms, n) group by drama),
      known as (update app.marks m set created_at = least(m.created_at, s.day) from sent s where m.account_id = v_me and m.kind = 'save' and m.target_id = s.drama returning m.target_id)
    insert into app.marks (account_id, target_id, kind, created_at)
      select v_me, drama, 'save', day from (select s.* from sent s join app.dramas d on d.id = s.drama where d.published_at is not null and s.drama not in (select target_id from known)
        order by n limit (select greatest(0, 5000 - count(*)) from app.marks where account_id = v_me and kind = 'save')) x order by n desc;
  end if;
  -- A batch takes its rows by viewer and episode, and so does this, or the two could wait for each other: the smaller id comes first.
  if p_guest < v_me then perform from app.watch_state where viewer_id = p_guest order by episode_id for update; end if;
  loop
    v_places := array(select g from app.watch_state g where viewer_id = p_guest and (v_first or seq <= v_joined));
    exit when cardinality(v_places) = 0;
    v_last := greatest(v_last, (select max(seq) from unnest(v_places)));
    with moved as (insert into app.watch_state as ws (viewer_id, episode_id, position_ms, finished, seq, seen_at)
      select v_me, episode_id, position_ms, finished, seq, seen_at from unnest(v_places) g
        where not v_paused and not exists (select from app.watch_spans s where s.viewer_id in (p_guest, v_me)
          and g.seq >= s.from_ms and g.seq < s.until_ms and (s.episodes is null or g.episode_id = any (s.episodes)))
        order by episode_id
      on conflict (viewer_id, episode_id) do update set finished = ws.finished or excluded.finished,
        position_ms = case when excluded.seq > ws.seq then excluded.position_ms else ws.position_ms end,
        seq = greatest(ws.seq, excluded.seq), seen_at = greatest(ws.seen_at, excluded.seen_at) returning episode_id)
      select v_moved || array_agg(episode_id) into v_moved from moved;
    perform from app.watch_state where viewer_id = p_guest order by episode_id for update;
    delete from app.watch_state w using unnest(v_places) g where w.viewer_id = p_guest and w.episode_id = g.episode_id and w.seq = g.seq;
  end loop;                                                                -- once more when a batch moved a place on in between
  if v_first then
    update app.watch_joins set joined_ms = greatest((extract(epoch from clock_timestamp()) * 1000)::bigint, v_last) where guest_id = p_guest returning joined_ms into v_joined;
    -- A paused account takes no history: for all that this guest watched it is as if he had cleared it.
    if v_paused then insert into app.watch_spans (viewer_id, kind, from_ms, until_ms) values (p_guest, 'clear', 0, v_joined + 1); end if;
  end if;
  return jsonb_build_object('moved', (select count(distinct id) from unnest(v_moved) id), 'state', case when v_paused then 'paused' else 'joined' end,
    'listed', (select count(*) from app.marks where account_id = v_me and kind = 'save' and target_id = any (p_dramas)));
end $$;
revoke all on function app.viewer_merge(uuid, uuid[], bigint[]) from public;
grant execute on function app.viewer_merge(uuid, uuid[], bigint[]) to app_user;
