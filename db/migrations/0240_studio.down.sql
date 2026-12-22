drop trigger title_key on app.episodes; drop trigger title_key on app.dramas;
drop function app.title_key();
alter table app.episodes drop column title_key; alter table app.dramas drop column title_key;
drop function app.unanswered(uuid);
drop function app.new_followers(uuid, date);
drop index app.marks_followed_idx;
drop function app.rights_given(uuid);
drop function app.rights_edition();
