-- What the rollup has counted for each viewer stays (0019), so nothing counts twice when this is put up again. The day counts by
-- link, cover, state and signal (app.day_counts) are lost.
drop index app.watch_spans_until_idx, app.watch_joins_joined_idx;
drop function app.watch_drop(text, date), app.watch_days(), app.viewer_merge(uuid), app.known_share(uuid, text), app.add_counts(integer[], integer[]), app.add_sources(jsonb, jsonb), app.start_hist(integer[]),
  app.quantile_ms(integer[], double precision), app.still_there(integer[], integer[]);
drop aggregate app.join_lists(bigint[]);
drop table app.day_counts, app.watch_rolls;
