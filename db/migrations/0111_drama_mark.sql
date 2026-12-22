-- VD-118.05 to VD-118.08 · One mark for every drama: coming soon, running, on pause or complete, with how many episodes are out of
-- how many are planned. It is worked out from the episodes whenever somebody reads it and written nowhere, so it cannot go stale.

-- When a quiet drama goes on pause: three days after its creator was told, in the step that sets this (worker, quiet.ts).
alter table app.dramas add column pause_at timestamptz;

-- No "set" here: only so the planner puts it into the query that asks, and a list of thirty costs no thirty calls.
create function app.drama_mark(d app.dramas) returns table (word text, released integer, planned integer) language sql stable as $$
  select case when x.released = 0 then 'soon' when d.completed and x.released >= coalesce(d.planned_episodes, 1) then 'complete'
      when d.pause_at <= now() then 'paused' else 'running' end, x.released, d.planned_episodes
    from (select count(*)::int as released from app.episodes e where e.drama_id = d.id and e.state = 'published' and not e.held) x $$;

-- A creator's "complete" needs every planned episode out and checked; where no plan was said, every slot there is was planned. A plan
-- is never below an episode that is out, and a longer one takes "complete" back.
create function app.guard_plan() returns trigger language plpgsql set search_path = '' as $$
declare v_last integer; v_slots integer; v_good integer;
begin
  select coalesce(max(e.number) filter (where e.state = 'published'), 0), max(e.number), count(*) filter (where e.state = 'published' and not e.held and m.state = 'ready')
    into v_last, v_slots, v_good from app.episodes e left join app.media_assets m on m.id = e.media_id where e.drama_id = new.id;
  if new.planned_episodes < v_last then
    raise exception 'more episodes are out' using errcode = 'TR005', detail = jsonb_build_object('path', 'planned_episodes', 'code', 'minimum', 'minimum', v_last);
  end if;
  if new.completed then
    new.planned_episodes := coalesce(new.planned_episodes, v_slots, 1);
    if not old.completed then
      if v_good < new.planned_episodes then
        raise exception 'a planned episode is not out' using errcode = 'TR005', detail = jsonb_build_object('path', 'completed', 'code', 'missing', 'missing', new.planned_episodes - v_good);
      end if;
      new.pause_at := null;
    end if;
    new.completed := v_good >= new.planned_episodes;
  end if;
  return new;
end $$;
create trigger guard_plan before update of completed, planned_episodes on app.dramas for each row
  when (current_user = 'app_user' and (old.completed, old.planned_episodes) is distinct from (new.completed, new.planned_episodes)) execute function app.guard_plan();

-- An episode that goes out above the plan makes the plan longer; a release or a new date for one ends the pause at once. Whoever
-- moves an episode holds its drama already, so this never waits. Written once for a hundred episodes.
create function app.follow_release() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update app.dramas d set pause_at = case when not x.fresh then d.pause_at end, planned_episodes = case when d.planned_episodes < x.last then x.last else d.planned_episodes end
    from (select n.drama_id as id, max(n.number) filter (where n.state = 'published') as last, bool_or(o.state in ('draft', 'scheduled')) as fresh
      from new_rows n join old_rows o on o.id = n.id where n.state <> o.state and n.state in ('scheduled', 'published') group by 1) x
    where d.id = x.id and (x.fresh and d.pause_at is not null or d.planned_episodes < x.last);
  return null;
end $$;
create trigger follow_release after update on app.episodes referencing old table as old_rows new table as new_rows for each statement execute function app.follow_release();
create trigger page_pause after update of pause_at on app.dramas for each row
  when (old.pause_at <= now() and new.pause_at is null and new.state = 'published' and not new.held) execute function app.page_drama();

-- The search's filter word, whatever wrote the row (0043): the mark's word, not the creator's.
create function app.search_complete() returns trigger language plpgsql set search_path = '' as $$
begin
  new.words := ts_delete(new.words, '#complete') || coalesce((select array_to_tsvector(array['#complete']) from app.dramas d cross join lateral app.drama_mark(d) k
    where d.id = new.drama_id and k.word = 'complete'), '');
  return new;
end $$;
create trigger search_complete before insert or update of words on app.search_dramas for each row execute function app.search_complete();
create trigger search_plan after update of planned_episodes on app.dramas for each row
  when (old.completed and new.completed and old.planned_episodes is distinct from new.planned_episodes and new.state = 'published' and not new.held) execute function app.search_drama();

-- The word that comes three days before a pause: about the last episode that went out, once for each quiet time.
alter table app.inbox drop constraint inbox_kind_check, drop constraint inbox_check1,
  add constraint inbox_kind_check check (kind in ('reply', 'mention', 'heart', 'strike', 'decision', 'held', 'failed', 'quiet')),
  add constraint inbox_check1 check ((kind in ('held', 'failed', 'quiet')) = (episode_id is not null));

revoke all on function app.drama_mark(app.dramas), app.guard_plan(), app.follow_release(), app.search_complete() from public;
grant execute on function app.drama_mark(app.dramas) to app_user, app_worker;
