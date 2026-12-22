-- VD-510.06 · The episodes I like, the newest like on top. A function, because one stays in my list when nobody can see it any more.
-- My likes of comments and of whole dramas are no episodes.
create index marks_liked_idx on app.marks (account_id, created_at desc, target_id desc) where kind = 'like';
create function app.liked_episodes(p_before timestamptz, p_id uuid, p_size integer) returns table (id uuid, drama_id uuid, liked_at timestamptz)
  language sql stable security definer set search_path = '' as $$
  select e.id, e.drama_id, m.created_at from app.marks m join app.episodes e on e.id = m.target_id
    where m.account_id = (select app.me()) and m.kind = 'like' and (m.created_at, m.target_id) < (coalesce(p_before, 'infinity'), p_id)
    order by m.created_at desc, m.target_id desc limit p_size $$;
revoke all on function app.liked_episodes(timestamptz, uuid, integer) from public;
grant execute on function app.liked_episodes(timestamptz, uuid, integer) to app_user;
