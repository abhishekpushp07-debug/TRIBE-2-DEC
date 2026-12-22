create or replace function app.watch_drop(p_table text, p_day date) returns void language plpgsql security definer set search_path = '' set lock_timeout = '15ms' as $$
declare v_keep integer := case p_table when 'watch_viewers' then 8 when 'passes' then 1 else 3 end;
begin
  if not exists (select from app.day_tables() t where t = p_table) or p_day >= (now() at time zone 'Asia/Kolkata')::date - v_keep
      or (p_table <> 'passes' and (select min(done_to) from app.watch_rolls) < (p_day + case p_table when 'watch_viewers' then 8 else 1 end)::timestamp at time zone 'Asia/Kolkata') then
    raise exception 'day still open' using errcode = '55000';
  end if;
  execute format('drop table if exists app.%I', p_table || '_' || to_char(p_day, 'YYYYMMDD'));
  if p_table = 'watch_viewers' then delete from app.watch_salts where day = p_day; end if;
end $$;
alter table app.data_map no force row level security;
delete from app.data_map where relation = 'walkers';
alter table app.data_map force row level security;
drop trigger note_wall on app.dramas;
drop function app.note_wall(), app.india_week(timestamptz);
drop view app.drama_team;
drop table app.walk_rolls, app.door_weeks, app.walk_days, app.wall_places, app.walk_weeks, app.walkers;
drop type app.visit;
