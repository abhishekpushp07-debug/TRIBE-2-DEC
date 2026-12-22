drop policy accounts_age on app.accounts; drop policy dramas_count on app.search_dramas; drop policy channels_count on app.search_channels;
drop function app.words_behind(tsquery[], tsquery[], integer), app.asked_by_worker(), app.forget_searches(uuid), app.drop_marks(date), app.pause_searches(boolean), app.clear_searches(interval, text),
  app.search_away(uuid, tstzmultirange, tstzmultirange), app.keep_searches(text, text[], text[], integer[], boolean[]), app.india_day(), app.word_is_out(text), app.search_sign(text);
drop table app.words_out, app.word_lists, app.search_counts, app.search_marks, app.search_secret, app.search_settings, app.searches;
drop function app.mark_slot(date);
