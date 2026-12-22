-- VD-316.04, VD-613.01, VD-824.22 · What the phones tell beside the plays: how long those waited who left before the first picture,
-- and what ended the app on a phone.
alter table app.watch_events add column waited_ms integer check (waited_ms between 0 and 120000);  -- from the tap to the end of a try without a picture
alter table app.episode_days add column quit_hist integer[] not null default '{}';               -- those who left before the first picture, by the time waited, in the buckets of start_hist
comment on column app.episode_days.sources is 'The views by the door they came through: they add up to views.';

-- app.beacons() of 0019 with one more column, the last. A try that never showed a picture moves no place.
drop function app.beacons(uuid[], uuid[], uuid[], bigint[], bigint[], integer[], integer[], integer[], integer[], integer[], integer[], smallint[], smallint[],
  text[], text[], text[], text[], text[], text[], text[], text[], text[], boolean[]);
create function app.beacons(p_viewer uuid[], p_episode uuid[], p_id uuid[], p_ms bigint[], p_play bigint[], p_watched integer[], p_played integer[],
  p_from integer[], p_to integer[], p_start integer[], p_stall integer[], p_quality smallint[], p_cover smallint[], p_source text[], p_first text[],
  p_outcome text[], p_share text[], p_region text[], p_app text[], p_net text[], p_phone text[], p_supplier text[], p_counted boolean[],
  p_waited integer[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_counted bigint := (extract(epoch from now()) * 1000)::bigint - 604800000;
begin
  if cardinality(p_id) > 5000 then raise exception 'batch too large' using errcode = '22023'; end if;
  for i in 1..2 loop
    begin
      with x as materialized (
          select r.*, coalesce(j.account_id, r.sender) as v from unnest(p_viewer, p_episode, p_id, p_ms, p_play, p_watched, p_played, p_from, p_to, p_start,
              p_stall, p_quality, p_cover, p_source, p_first, p_outcome, p_share, p_region, p_app, p_net, p_phone, p_supplier, p_counted, p_waited)
              as r(sender, e, id, ms, play, watched, played, f, t, start, stall, quality, cover, source, first, outcome, share, region, app, net, phone, supplier, counted, waited)
            left join app.watch_joins j on j.guest_id = r.sender and r.ms <= j.joined_ms),
        m as materialized (
          select x.*, s.paused from x left join lateral (select bool_or(p.kind = 'pause') as paused from app.watch_spans p
            where p.viewer_id = x.v and x.ms >= p.from_ms and x.ms < p.until_ms and (p.episodes is null or x.e = any (p.episodes))) s on true),
        raw as (insert into app.watch_events (happened, id, viewer_id, episode_id, play, watched_ms, played_ms, from_ms, to_ms, start_ms, stall_ms, quality,
              cover, source, first, outcome, share, region, app, net, phone, supplier, waited_ms)
          select to_timestamp(ms / 1000.0), id, case when paused then app.day_code(sender, app.india_day(ms)) else sender end, e, play, watched, played,
              f, t, start, stall, quality, cover, source, first, outcome, share, region, app, net, phone, supplier, waited
            from m where ms > v_counted and counted and not ((paused is true or v <> sender) and exists (select from app.episodes o where o.id = e and o.owner_id = v)))
      insert into app.watch_state as ws (viewer_id, episode_id, position_ms, finished, seq)
        select distinct on (v, e) v, e, t, outcome = 'finished', ms from m where paused is null and outcome <> 'failed' and waited is null order by v, e, ms desc
        on conflict (viewer_id, episode_id) do update
          set position_ms = excluded.position_ms, finished = ws.finished or excluded.finished, seq = excluded.seq, seen_at = now()
          where excluded.seq > ws.seq;
      exit;
    exception when check_violation then if i = 2 then raise; end if;       -- the day got its partition while this batch waited
    end;
  end loop;
end $$;
revoke all on function app.beacons(uuid[], uuid[], uuid[], bigint[], bigint[], integer[], integer[], integer[], integer[], integer[], integer[], smallint[], smallint[],
  text[], text[], text[], text[], text[], text[], text[], text[], text[], boolean[], integer[]) from public;
grant execute on function app.beacons(uuid[], uuid[], uuid[], bigint[], bigint[], integer[], integer[], integer[], integer[], integer[], integer[], smallint[], smallint[],
  text[], text[], text[], text[], text[], text[], text[], text[], text[], boolean[], integer[]) to app_user;

-- A crash, a hang or a kill of the app on some phone: the version, the kind and the line of our own code. No viewer, no phone, no text.
create table app.app_faults (
  id       uuid primary key,                                              -- made on the phone: a note that comes twice is one row
  happened timestamptz not null,
  at       timestamptz not null default now(),                            -- when it arrived
  app      text not null,
  kind     text not null check (kind in ('crash', 'hang', 'kill')),
  place    text
);
create index app_faults_at_idx on app.app_faults (at);
alter table app.app_faults enable row level security, force row level security;
create policy say    on app.app_faults for insert to app_user with check (at = now());
create policy worker on app.app_faults for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant insert (id, happened, app, kind, place) on app.app_faults to app_user;
grant select, delete on app.app_faults to app_worker;
