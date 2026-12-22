drop policy api_batch on app.episodes;
drop function app.beacons(uuid[], uuid[], uuid[], bigint[], bigint[], integer[], integer[], integer[], integer[], integer[], integer[], smallint[], smallint[],
  text[], text[], text[], text[], text[], text[], text[], text[], text[], boolean[]), app.signals(uuid[], uuid[], uuid[], uuid[], bigint[], text[]),
  app.cards(uuid[], uuid[], bigint[], text[], text[], text[], text[]), app.watch_partition(date), app.day_tables(), app.watch_name(uuid, bigint), app.day_code(uuid, date);
drop table app.episode_days, app.watch_viewers, app.watch_cards, app.watch_signals, app.watch_events, app.watch_salts, app.watch_joins, app.watch_spans, app.watch_state;
drop function app.viewer_id(), app.india_day(bigint);
