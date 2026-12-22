create or replace view app.viewer_marks with (security_invoker = true) as
  select null::uuid as viewer_id, null::uuid as drama_id, null::text as kind, null::timestamptz as made_at where false;
drop function app.history_allowed();
drop view app.taste_signals, app.viewer_places;
drop table app.continue_removed, app.choices, app.hides;
