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
  kind     text not null check (kind in ('feed', 'trending', 'fresh', 'complete', 'trial', 'ua16')),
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
create policy feed_lists_public on app.feed_lists for select to app_user using (kind in ('feed', 'trending', 'fresh', 'complete', 'trial', 'ua16'));
create policy feed_lists_worker on app.feed_lists for all to app_worker
  using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select on app.feed_lists to app_user;
grant select, insert, delete on app.feed_lists to app_worker;

-- The newest version of every list.
create view app.newest_lists with (security_invoker = true) as
  select l.* from app.feed_lists l where not exists (select from app.feed_lists n
    where (n.kind, n.language, n.genre) = (l.kind, l.language, l.genre) and n.version > l.version);
grant select on app.newest_lists to app_user;

-- VD-410 · What the viewers of a drama watched next, best first. Each link stands for 20 people or more; none of them is here.
create table app.related (
  drama_id uuid primary key references app.dramas (id) on delete cascade,
  dramas   uuid[] not null check (cardinality(dramas) between 1 and 10)
);
alter table app.related enable row level security; alter table app.related force row level security;
create policy related_public on app.related for select to app_user using (exists (select from app.dramas d where d.id = drama_id and d.state = 'published' and not d.held));
create policy related_worker on app.related for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select on app.related to app_user;
grant select, insert, update, delete on app.related to app_worker;

-- VD-412 · The shelf the house picks for a language, saved as a whole. revision: two editors never overwrite each other.
create table app.pick_shelves (
  language text primary key,
  revision integer not null check (revision > 0)
);
create table app.picks (
  language  text not null references app.pick_shelves (language) on delete cascade,
  place     integer not null check (place between 1 and 20),
  drama_id  uuid not null references app.dramas (id) on delete cascade,
  starts_at timestamptz not null,
  ends_at   timestamptz not null check (ends_at > starts_at),
  primary key (language, place),
  unique (language, drama_id)
);
create index picks_drama_idx on app.picks (drama_id);
-- Nobody is an editor before staff have their own login and roles (VD-721): until then this is a no.
create function app.edits_picks() returns boolean language sql stable set search_path = '' as $$ select false $$;
revoke all on function app.edits_picks() from public;
grant execute on function app.edits_picks() to app_user;
alter table app.pick_shelves enable row level security; alter table app.pick_shelves force row level security;
alter table app.picks        enable row level security; alter table app.picks        force row level security;
create policy pick_shelves_editor on app.pick_shelves for all to app_user using ((select app.edits_picks())) with check ((select app.edits_picks()));
create policy picks_editor        on app.picks        for all to app_user using ((select app.edits_picks())) with check ((select app.edits_picks()));
-- A little ahead of its time, so that the shared answer knows when it changes.
create policy picks_public        on app.picks        for select to app_user using (ends_at > now() and starts_at < now() + interval '10 minutes');
create policy pick_shelves_worker on app.pick_shelves for select to app_worker using ((select app.worker_id()) is not null);
create policy picks_worker        on app.picks        for select to app_worker using ((select app.worker_id()) is not null);
grant select, insert, update, delete on app.pick_shelves, app.picks to app_user;
grant select on app.pick_shelves, app.picks to app_worker;
