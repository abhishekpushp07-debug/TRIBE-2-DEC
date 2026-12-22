-- VD-402.07 · The card of a drama. Its views are those of its episodes (0019), added up in the counts everybody may read (0030).
-- The rollup writes day numbers; each change of them appends a delta, which the worker folds within seconds.
create function app.count_views() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into app.count_deltas select drama_id, 'views', sum(views) from added group by 1 having sum(views) <> 0;
  elsif tg_op = 'DELETE' then
    insert into app.count_deltas select drama_id, 'views', -sum(views) from gone group by 1 having sum(views) <> 0;
  else
    insert into app.count_deltas select drama_id, 'views', sum(d)
      from (select drama_id, views as d from added union all select drama_id, -views from gone) x
      group by 1 having sum(d) <> 0;
  end if;
  return null;
end $$;
revoke all on function app.count_views() from public;
create trigger views_added after insert on app.episode_days referencing new table as added for each statement execute function app.count_views();
create trigger views_gone  after delete on app.episode_days referencing old table as gone for each statement execute function app.count_views();
create trigger views_moved after update on app.episode_days referencing old table as gone new table as added for each statement execute function app.count_views();

-- What was counted before today.
alter table app.episode_days  no force row level security;
alter table app.target_counts no force row level security;
insert into app.target_counts (target_id, metric, n)
  select drama_id, 'views', sum(views) from app.episode_days group by 1 having sum(views) > 0;
alter table app.episode_days  force row level security;
alter table app.target_counts force row level security;

-- VD-402.04 · How many episodes of a drama are out, for a reader who has the drama already. Under the rules of each row, a page of
-- twenty dramas with a hundred episodes each takes two and a half times as long.
create function app.episodes_out(p_drama uuid) returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from app.episodes e where e.drama_id = p_drama and e.state = 'published' and not e.held
$$;
revoke all on function app.episodes_out(uuid) from public;
grant execute on function app.episodes_out(uuid) to app_user;

drop policy counts_public on app.target_counts;
create policy counts_public on app.target_counts for select to app_user using (metric in ('likes', 'saves', 'follows', 'shares', 'comments', 'views'));
