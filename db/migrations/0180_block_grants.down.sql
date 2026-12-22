-- A block that was given stays as a grant for its first episode.
create or replace function app.grant_ended() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(24, app.pass_lock(new.account_id));
  update app.passes p set over = true where p.viewer_id = new.account_id and p.drama_id = new.drama_id and not p.over
    and p.ends_at > greatest(now() + interval '2 hours', least(new.valid_until, new.revoked_at) + interval '15 minutes')
    and not exists (select from app.grants g where g.account_id = new.account_id and g.drama_id = new.drama_id and g.revoked_at is null
      and (g.episode_id is null or g.episode_id = new.episode_id) and coalesce(g.valid_until, 'infinity') >= p.ends_at - interval '15 minutes');
  if found then perform app.pass_lines(new.account_id); end if;
  return null;
end $$;
create or replace function app.drama_access(p_drama uuid, p_episode uuid default null) returns table (episode_id uuid, number integer, access text)
language sql stable set search_path = '' as $$
  select e.id, e.number, case
    when e.number <= d.free_episodes then 'free'
    when d.owner_id = (select app.me()) or mine.whole or e.id = any (mine.episodes) then 'granted'
    else 'locked' end
  from app.dramas d
  cross join lateral (select coalesce(bool_or(g.episode_id is null), false) as whole, coalesce(array_agg(g.episode_id), '{}') as episodes
    from app.grants g where g.account_id = (select app.me()) and g.drama_id = d.id
      and g.revoked_at is null and g.valid_from <= now() and (g.valid_until is null or g.valid_until > now())) mine
  join app.episodes e on e.drama_id = d.id
  where d.id = p_drama and d.state = 'published' and not d.held and e.state = 'published' and not e.held and (p_episode is null or e.id = p_episode)
$$;
alter table app.data_map no force row level security;
update app.data_map set takes = replace(takes, ' lower(numbers) as from_number, upper(numbers) - 1 as to_number,', '') where relation = 'grants';
alter table app.data_map force row level security;
alter table app.grants drop column numbers;
