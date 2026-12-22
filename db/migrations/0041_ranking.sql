-- VD-403, VD-404, VD-420 · What the order of the lists rests on: day numbers of each drama, and one row of inputs with its score.

-- What the ranking asks of watching, marks and cards shown, and nothing else. Whoever changes those tables changes these views.
-- One row for each viewer, episode and day. share: thousandths of the episode. The creator's own plays are not in it.
create view app.viewer_days with (security_invoker = true) as
  select w.day, w.viewer_id, e.drama_id, e.number, sum(w.watched_ms)::bigint as watched_ms,
    least(1000, sum(w.watched_ms) * 1000 / m.duration_ms)::integer as share
  from (select distinct day, id, viewer_id, episode_id, watched_ms from app.watch_events) w -- a resend repeats its id
  join app.episodes e on e.id = w.episode_id
  join app.dramas d on d.id = e.drama_id and d.owner_id <> w.viewer_id
  join app.media_assets m on m.id = e.media_id
  group by w.day, w.viewer_id, e.drama_id, e.number, m.duration_ms;
-- Likes, follows and shares, hides and reports: kind is one of 'like', 'follow', 'share', 'hide', 'report'. None are kept yet.
create view app.viewer_marks with (security_invoker = true) as
  select null::uuid as viewer_id, null::uuid as drama_id, null::text as kind, null::timestamptz as made_at where false;
-- Cards that stood on a screen for a second. None are kept yet.
create view app.viewer_shows with (security_invoker = true) as
  select null::date as day, null::uuid as viewer_id, null::uuid as drama_id where false;
grant select on app.viewer_days, app.viewer_marks, app.viewer_shows to app_worker;

-- One drama on one India day. Viewers seen for the first time that day carry at most a fifth of every number (VD-403.04), so
-- the numbers are not whole.
create table app.rank_days (
  day      date not null,
  drama_id uuid not null references app.dramas (id) on delete cascade,
  viewers  numeric not null,                                              -- people who watched 3 s or more of an episode
  went_on  numeric not null,                                              -- of them, those who watched two episodes or more
  shares   numeric not null,                                              -- episodes watched, in whole and parts
  hearts   numeric not null,                                              -- likes, follows and shares of people who watched
  hides    numeric not null,                                              -- hides and reports of people who watched
  shows    integer not null,                                              -- people whose turn it was to be shown the card, and who were
  primary key (day, drama_id)
);
create index rank_days_drama_idx on app.rank_days (drama_id, day);

create table app.rank_inputs (
  drama_id      uuid primary key references app.dramas (id) on delete cascade,
  language      text not null,
  episodes      integer not null,                                         -- out now
  viewers_7     numeric not null,
  went_on_7     numeric not null,
  shares_7      numeric not null,
  hearts_7      numeric not null,
  hides_7       numeric not null,
  viewers_28    numeric not null,
  went_on_28    numeric not null,
  shares_28     numeric not null,
  hearts_28     numeric not null,
  hides_28      numeric not null,
  shows_28      integer not null,
  day_viewers   numeric not null,                                         -- about the last 24 hours
  usual_viewers numeric,                                                  -- a day of the week before; null: it was not out yet
  seen_on       date,
  formula       integer not null,                                         -- the version of score.ts that made the two scores
  score         double precision not null,
  trend         double precision not null
);
create index rank_inputs_score_idx on app.rank_inputs (language, score desc, drama_id) where score > 0;
create index rank_inputs_trend_idx on app.rank_inputs (language, trend desc, drama_id) where trend > 0;

-- Hides and reports are in these numbers, so no caller of the API may read them, not even the creator: no grant, no policy.
alter table app.rank_days   enable row level security; alter table app.rank_days   force row level security;
alter table app.rank_inputs enable row level security; alter table app.rank_inputs force row level security;
create policy rank_days_worker   on app.rank_days   for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy rank_inputs_worker on app.rank_inputs for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, insert, update, delete on app.rank_days, app.rank_inputs to app_worker;

-- VD-404.04: where a viewer stands with a drama, from 0 to 1. A phone takes the trial pool in this order, lowest first, so one
-- shared pool shows different dramas to different people, and the server knows whose turn a drama was without a record of it.
create function app.trial_draw(p_viewer uuid, p_drama uuid) returns double precision language sql immutable strict parallel safe set search_path = '' as $$
  select ('x' || left(md5(p_viewer::text || p_drama::text), 8))::bit(32)::bigint / 4294967296.0 $$;
revoke all on function app.trial_draw(uuid, uuid) from public;
grant execute on function app.trial_draw(uuid, uuid) to app_worker;
