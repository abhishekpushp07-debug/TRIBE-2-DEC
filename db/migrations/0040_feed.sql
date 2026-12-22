-- VD-401, VD-423 · The shared lists of the feed. The worker writes them, the API reads one page of one row, and what may be
-- shown is decided in one view that both of them read.

-- The one answer to "may this drama stand in a list?": out, listed, not held, rated, with a finished cover, and a first
-- episode that starts now. It reads with the caller's own rights, so row security still decides what the caller sees.
-- A UA16 drama is in it: a default list asks for rating <> 'UA16' beside it (ruling 3).
create view app.eligible_dramas with (security_invoker = true) as
  select d.id, d.channel_id, d.language, d.genres, d.rating, d.published_at, d.cover_id, e.id as episode_id, e.media_id
  from app.dramas d
  join app.channels c on c.id = d.channel_id and c.state = 'active'
  join app.episodes e on e.drama_id = d.id and e.number = 1 and e.state = 'published' and not e.held
  where d.state = 'published' and not d.held and d.listed and d.rating is not null
    and exists (select from app.media_assets m where m.id = d.cover_id and m.state = 'ready')
    and exists (select from app.media_assets m where m.id = e.media_id and m.state = 'ready');
grant select on app.eligible_dramas to app_user, app_worker;

-- One row is one version of one list, and never changes: a viewer who scrolls keeps his version. The genre '' is every genre.
create table app.feed_lists (
  kind     text not null check (kind in ('feed', 'trending', 'fresh', 'trial', 'ua16')),
  language text not null check (language in ('hi', 'en', 'bn', 'te', 'mr', 'ta', 'ur', 'gu', 'kn', 'or', 'ml', 'pa', 'as', 'bho')),
  genre    text not null default '' check (genre in ('', 'romance', 'family', 'revenge', 'thriller', 'crime', 'mystery', 'comedy',
             'horror', 'fantasy', 'action', 'youth', 'history', 'devotional', 'social')),
  version  integer not null check (version > 0),
  dramas   uuid[] not null check (cardinality(dramas) <= 1000),
  built_at timestamptz not null,
  primary key (kind, language, genre, version),
  check (genre = '' or kind in ('feed', 'trending'))
);
alter table app.feed_lists enable row level security; alter table app.feed_lists force row level security;
-- The kinds everyone may read, by name: a kind added later stays closed until it is written here. Nobody owns a list.
create policy feed_lists_public on app.feed_lists for select to app_user using (kind in ('feed', 'trending', 'fresh', 'trial', 'ua16'));
create policy feed_lists_worker on app.feed_lists for all to app_worker
  using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select on app.feed_lists to app_user;
grant select, insert, delete on app.feed_lists to app_worker;
