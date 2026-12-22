drop policy marks_add on app.marks;
create policy marks_add on app.marks for insert to app_user with check (account_id = (select app.me()) and (
  exists (select from app.dramas d where d.id = target_id and d.state = 'published' and not d.held)
  or (kind = 'like' and exists (select from app.episodes e join app.dramas d on d.id = e.drama_id
    where e.id = target_id and e.state = 'published' and not e.held and d.state = 'published' and not d.held))
  or (kind = 'follow' and exists (select from app.channels c where c.id = target_id and c.state = 'active'))));
drop function app.comment_reason(app.comments);
drop table app.comments, app.comment_rules, app.blocks, app.words, app.kept_comments;
drop function app.comment_place(uuid), app.comment_new(), app.comment_change(), app.block_changed(), app.count_comments(), app.held_word(text, uuid),
  app.blocked_by(uuid, uuid), app.keep_comment(uuid, text);
