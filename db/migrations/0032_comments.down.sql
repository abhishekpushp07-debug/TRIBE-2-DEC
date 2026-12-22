drop policy marks_add on app.marks;
create policy marks_add on app.marks for insert to app_user with check (account_id = (select app.me()) and (
  exists (select from app.dramas d where d.id = target_id and d.state = 'published' and not d.held)
  or (kind = 'follow' and exists (select from app.channels c where c.id = target_id and c.state = 'active'))));
drop function app.comment_reason(app.comments);
drop table app.comments, app.comment_rules, app.blocks, app.words;
drop function app.comment_new(), app.comment_change(), app.count_comments(), app.held_word(text, uuid), app.contact_refused(uuid, uuid);
