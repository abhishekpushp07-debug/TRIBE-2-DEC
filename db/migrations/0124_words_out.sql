-- VD-419.06 · Staff take a word out of both lists of words at their own desk, and the staff log says who, when and why.
-- The log fits only ids, so a word has one; what the operator's command wrote about a person goes with the command.
alter table app.words_out add column id uuid not null default uuidv7() unique, drop column by_ref;

-- One row for one word: a second spelling of it replaces the first, and the log keeps both acts.
create function app.take_out_word(p_text text, p_reason text) returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_word constant text := app.search_key(p_text);
  v_id uuid;
begin
  if not app.has_role('reviewer', 'senior') then raise exception 'not theirs' using errcode = 'TS003'; end if;
  if v_word = '' then raise exception 'signs, no word' using errcode = 'TS011'; end if;
  insert into app.words_out as o (word, typed, reason) values (v_word, p_text, p_reason)
    on conflict (word) do update set typed = excluded.typed, reason = excluded.reason, at = now() returning o.id into v_id;
  perform app.log_act('word.take_out', null, v_id, p_reason);
  return v_id;
end $$;
drop policy out_worker on app.words_out;
revoke all on app.words_out from app_worker;
create policy out_staff on app.words_out for all to owner_migrator
  using ((select app.has_role('reviewer', 'senior'))) with check ((select app.has_role('reviewer', 'senior')));
revoke all on function app.take_out_word(text, text) from public;
grant execute on function app.take_out_word(text, text) to app_user;

-- VD-418.08 · Who asks, by one row of the index. The migrator's functions see the table of sessions through several policies,
-- one of which calls a function for each row: there the old form read every account there is, for each saved search. The epoch
-- is compared here too, since one of those policies does not: a session that ended opens none of these functions any more.
create or replace function app.me() returns uuid language sql stable set search_path = '' as $$
  select actor_id from app.session_epochs where actor_id = (select app.actor_id()) and epoch = (select app.session_epoch()) $$;
