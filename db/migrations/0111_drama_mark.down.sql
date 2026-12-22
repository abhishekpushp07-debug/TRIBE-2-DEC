alter table app.inbox no force row level security;
delete from app.inbox where kind = 'quiet';
alter table app.inbox force row level security;
alter table app.inbox drop constraint inbox_kind_check, drop constraint inbox_check1,
  add constraint inbox_kind_check check (kind in ('reply', 'mention', 'heart', 'strike', 'decision', 'held', 'failed')),
  add constraint inbox_check1 check ((kind in ('held', 'failed')) = (episode_id is not null));
drop trigger search_plan on app.dramas; drop trigger page_pause on app.dramas; drop trigger guard_plan on app.dramas;
drop trigger search_complete on app.search_dramas; drop trigger follow_release on app.episodes;
drop function app.search_complete(), app.follow_release(), app.guard_plan(), app.drama_mark(app.dramas);
alter table app.dramas drop column pause_at;
