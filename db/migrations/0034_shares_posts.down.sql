drop policy counts_answer on app.target_counts;
drop function app.poll_votes(uuid), app.link_target(text), app.share(uuid[], uuid, text, inet);
drop table app.votes, app.posts, app.share_sources, app.shares;
drop function app.vote_write(), app.post_write(), app.count_share();
