drop trigger search_drama on app.dramas; drop trigger search_drama_change on app.dramas;
drop trigger search_channel on app.channels; drop trigger search_channel_change on app.channels; drop trigger search_channel on app.handles;
drop trigger search_episodes on app.episodes; drop trigger search_file on app.media_assets;
drop policy dramas_searched on app.dramas; drop policy episodes_searched on app.episodes; drop policy channels_searched on app.channels;
drop policy handles_searched on app.handles; drop policy files_searched on app.media_assets;
drop function app.search_find(tsquery[], tsquery, text, boolean, integer, bigint, uuid, integer, text, text[], text[], tsquery[]), app.search_find_channels(tsquery[], integer, bigint, uuid, integer),
  app.search_near(tsquery, tsquery, boolean, boolean, bigint, uuid, integer, text, text[], text[], tsquery[]), app.search_count(tsquery, boolean),
  app.search_scan(tsquery, tsquery, text, boolean, bigint, uuid, integer, boolean), app.search_alternatives(text, integer, boolean, boolean), app.search_known(text), app.anywhere(text);
drop table app.search_names, app.search_dramas, app.search_channels, app.search_words;
drop function app.search_named(), app.search_file(), app.search_episodes(), app.search_channel(), app.search_drama(), app.search_write_channels(uuid[]), app.search_write(uuid[]),
  app.learn_words(text[]), app.search_lexemes(integer, text[], text[]), app.fewer(text), app.judge_name(), app.lexeme(text, boolean), app.asked_by_api(),
  app.search_key(text), app.search_mapped(text, integer), app.search_sound(text, integer, integer), app.search_rule();
drop table app.key_words, app.key_steps;
drop extension fuzzystrmatch, pg_trgm;
