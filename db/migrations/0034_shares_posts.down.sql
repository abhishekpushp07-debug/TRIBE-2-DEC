drop policy rules_answer on app.comment_rules;
alter policy comments_public on app.comments using (state in ('shown', 'deleted') and (select true from app.episodes e where e.id = episode_id) is true);
create or replace function app.comment_place(p_episode uuid) returns table (access text, drama_id uuid, owner_id uuid, closed boolean)
  language sql stable set search_path = '' as $$
  select a.access, d.id, d.owner_id, exists (select from app.comment_rules r where r.drama_id = d.id and r.closed)
    from app.episode_access(p_episode) a (access) join app.episodes e on e.id = p_episode join app.dramas d on d.id = e.drama_id where a.access is not null $$;
drop function app.premiere(uuid);
drop table app.premieres;
drop function app.premiere_new();
drop policy counts_answer on app.target_counts;
drop function app.poll_votes(uuid), app.link_target(text), app.share(uuid[], uuid, text, inet);
drop table app.votes, app.posts, app.share_sources, app.shares;
drop function app.vote_write(), app.post_write(), app.count_share();
