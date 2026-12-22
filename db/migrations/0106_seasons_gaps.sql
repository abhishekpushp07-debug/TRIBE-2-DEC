-- VD-111.03, VD-111.04 · A season is a label that never goes back along the episode numbers, and an episode that is taken away
-- leaves its number behind.

-- Seasons from before the rule are put in order once: an episode stands in the highest season up to it.
alter table app.episodes no force row level security;
update app.episodes e set season = x.season
  from (select id, max(season) over (partition by drama_id order by number) as season from app.episodes) x where x.id = e.id and x.season > e.season;
alter table app.episodes force row level security;

-- Looked at when the statement is over, so that a whole season can move in one. Whoever changes the order of a drama holds its
-- row: two changes that are each right never add up to a wrong one. The detail of the refusal is the issue the API sends.
create function app.guard_season() returns trigger language plpgsql set search_path = '' as $$
declare v_before integer; v_after integer;
begin
  perform from app.dramas where id = new.drama_id for no key update;
  select season into v_before from app.episodes where drama_id = new.drama_id and number < new.number order by number desc limit 1;
  select season into v_after from app.episodes where drama_id = new.drama_id and number > new.number order by number limit 1;
  if new.season < v_before or new.season > v_after then
    raise exception 'a season never goes back' using errcode = 'TR106', detail = jsonb_build_object('path', format('episodes.%s.season', new.number))
      || case when new.season < v_before then jsonb_build_object('code', 'minimum', 'minimum', v_before) else jsonb_build_object('code', 'maximum', 'maximum', v_after) end;
  end if;
  return null;
end $$;
revoke all on function app.guard_season() from public;
create trigger guard_season after insert on app.episodes for each row execute function app.guard_season();
create trigger guard_season_change after update of number, season on app.episodes for each row
  when ((old.number, old.season) is distinct from (new.number, new.season)) execute function app.guard_season();

-- The numbers of a public drama whose episodes were out and are away now, each with its season and nothing else. What never went
-- out is no gap: a draft in the middle tells nobody that it is there.
create function app.gaps(p_drama uuid) returns table (number integer, season integer) language sql stable security definer set search_path = '' as $$
  select e.number, e.season from app.departures x join app.episodes e on e.id = x.id
    where x.drama_id = p_drama and exists (select from app.dramas d where d.id = p_drama and d.state = 'published' and not d.held) $$;
revoke all on function app.gaps(uuid) from public;
grant execute on function app.gaps(uuid) to app_user;
