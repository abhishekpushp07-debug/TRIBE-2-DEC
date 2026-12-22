alter table app.words no force row level security;
delete from app.words where owner_id is null or category in ('mild', 'fine');
insert into app.words (word, typed, category) values
  ('kuta', 'kutta', 'abuse'), ('kutiya', 'kutiya', 'abuse'), ('kamina', 'kamina', 'abuse'), ('harami', 'harami', 'abuse'),
  ('haramkhor', 'haramkhor', 'abuse'), ('haramzada', 'haramzada', 'abuse'),
  ('kil you', 'kill you', 'threat'), ('jan se mar dunga', 'jaan se maar dunga', 'threat'), ('acid atack', 'acid attack', 'threat'),
  ('porn', 'porn', 'sexual'), ('nude', 'nude', 'sexual'), ('sex chat', 'sex chat', 'sexual'),
  ('earn money online', 'earn money online', 'spam'), ('fri recharge', 'free recharge', 'spam'),
  ('loan aproved', 'loan approved', 'spam'), ('join my telegram', 'join my telegram', 'spam'),
  ('child', 'child', 'child'), ('kid', 'kid', 'child'), ('minor', 'minor', 'child'), ('schul girl', 'school girl', 'child'),
  ('bachi', 'bachi', 'child'), ('bacha', 'bacha', 'child'), ('nabalig', 'nabalig', 'child');
drop function app.staff_word_out(uuid), app.staff_word(text, text, text), app.staff_words(), app.drop_unseen(integer);
drop index app.comments_unseen_idx;
drop trigger comment_to_lane on app.comments;
drop function app.comment_to_lane();
drop function app.held_word(text, uuid, boolean);
alter table app.words drop column letters;
create function app.held_word(p_plain text, p_owner uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when bool_or(category = 'child') and bool_or(category = 'sexual') then 'CHILD'
      when bool_or(owner_id is null and category <> 'child') then 'WORD' when bool_or(owner_id is not null) then 'OWNER_WORD' end
    from app.words where (owner_id is null or owner_id = p_owner) and position(' ' || word || ' ' in p_plain) > 0 $$;
revoke all on function app.held_word(text, uuid) from public;
grant execute on function app.held_word(text, uuid) to app_user;
create or replace function app.comment_reason(c app.comments) returns text language sql stable security invoker set search_path = '' as $$
  select coalesce(app.held_word(c.plain, c.owner_id), case when c.reason in ('LINK', 'NUMBER') then c.reason end,
    case when char_length(c.plain) >= 14 and exists (select from app.comments x where x.account_id = c.account_id and x.id <> c.id
      and x.plain = c.plain and x.created_at > now() - interval '1 day') then 'REPEAT' end,
    case when app.blocked_by(c.owner_id, c.account_id) then 'BLOCKED' end) $$;
drop function app.said_before(app.comments);
drop index app.comments_copies_idx;
alter table app.data_map no force row level security;
delete from app.data_map where relation = 'comment_levels';
alter table app.data_map force row level security;
drop table app.comment_levels;
delete from app.words where char_length(word) > 80;
alter table app.words force row level security, drop constraint words_category_check, drop constraint words_word_check, add constraint words_category_check
  check (category in ('abuse', 'threat', 'sexual', 'spam', 'child', 'own')), add constraint words_word_check check (char_length(word) between 1 and 80);
-- What the older checks do not know keeps its place: the words of an unseen comment as a removed one, a comment that waits for no named
-- reason as one whose creator reads it first.
alter table app.kept_comments no force row level security;
update app.kept_comments set cause = 'removed' where cause = 'unseen';
alter table app.kept_comments force row level security, drop constraint kept_comments_cause_check, add constraint kept_comments_cause_check
  check (cause in ('reported', 'removed'));
alter table app.comments no force row level security;
update app.comments set reason = 'WORD' where reason in ('ALL', 'UNCHECKED');
alter table app.comments force row level security, drop constraint comments_reason_check, add constraint comments_reason_check
  check (reason in ('WORD', 'OWNER_WORD', 'LINK', 'NUMBER', 'REPEAT', 'BLOCKED', 'CHILD'));
