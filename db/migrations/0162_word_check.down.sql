create or replace function app.judge_name() returns trigger language plpgsql set search_path = '' as $$
begin new.held := app.held_word(new.plain, null) is not null; return new; end $$;
drop policy names_judged on app.search_names;
alter table app.data_map no force row level security;
delete from app.data_map where relation = 'text_checks';
alter table app.data_map force row level security;
drop trigger forget_texts on app.episodes; drop trigger forget_texts on app.dramas;
drop trigger guard_checks on app.channels; drop trigger guard_checks on app.episodes; drop trigger guard_checks on app.dramas;
drop function app.forget_texts(), app.guard_channel(), app.guard_slot_checks(), app.guard_checks(), app.refuse_held(jsonb), app.episode_held(app.episodes), app.drama_held(app.dramas),
  app.reread_done(integer), app.reread_texts(jsonb), app.live_texts(uuid), app.decide_text(uuid, text, text, text, uuid), app.check_texts(text, jsonb), app.keep_text(uuid, text, jsonb), app.text_reason(jsonb), app.text_hits(jsonb);
drop view app.texts;
alter table app.search_names drop column reading;
drop function app.text_passed(uuid, text, text, text), app.text_sum(text, text);
drop policy words_judged on app.words;
drop trigger words_taken on app.words; drop trigger words_added on app.words;
drop table app.text_checks, app.language_words, app.open_languages;
drop function app.words_changed(), app.words_edition();
drop table app.word_state;
