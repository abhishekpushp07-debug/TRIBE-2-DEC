-- VD-405 · What one viewer did, read in one short query by his own keys, however long his history is.

-- Ruling 25: what somebody did steers his feed only after his yes (0038), and his last word counts. No row is a no.
create or replace function app.history_allowed() returns boolean language sql stable set search_path = '' as $$
  select coalesce((select c.given from app.consents c where c.account_id = (select app.me()) and c.purpose = 'suggestions' order by c.created_at desc, c.id desc limit 1), false) $$;

-- The newest places of a viewer without a look at the others. 0019 keeps seq out of every index, so that a record moves a place on its page;
-- its day changes at most once a day, so that holds with this index too.
alter table app.watch_state add column day integer generated always as ((seq / 86400000)::integer) stored;
create index watch_state_newest_idx on app.watch_state (viewer_id, day desc);
create or replace view app.viewer_places with (security_invoker = true) as
  select w.viewer_id, w.episode_id, w.position_ms, w.finished, w.seq, w.day from app.watch_state w
  where not exists (select from app.watch_spans s where s.viewer_id = w.viewer_id and w.seq >= s.from_ms and w.seq < s.until_ms
    and (s.episodes is null or w.episode_id = any (s.episodes)));
drop view app.taste_signals;

-- The drama whose title was typed, if one has it: worked out once when the search is kept (0044) and not at every read of the feed.
alter table app.searches add column drama_id uuid;
create function app.name_search() returns trigger language plpgsql set search_path = '' set enable_seqscan = off as $$
begin
  new.drama_id := (select s.drama_id from app.search_dramas s where s.words @@ app.lexeme('=' || app.search_key(new.word)) order by s.quality desc, s.drama_id limit 1);
  return new;
end $$;
revoke all on function app.name_search() from public;
create trigger name_search before insert or update of word on app.searches for each row execute function app.name_search();

-- Facts everybody may know about dramas and episodes that are out, for many ids at once. The rules of row security ask them anew for every
-- row, which took half the time of the query; these answer the same for the ids they are given, and hold nothing about a person.
create function app.dramas_of(p_episodes uuid[]) returns table (id uuid, drama_id uuid, number integer) language sql stable security definer rows 1000
set search_path = '' set enable_seqscan = off as $$
  select e.id, e.drama_id, e.number from app.episodes e where e.id = any (p_episodes) and e.published_at is not null $$;
create function app.next_out(p_dramas uuid[], p_numbers integer[]) returns table (drama_id uuid, published_at timestamptz) language sql stable security definer rows 100
set search_path = '' set enable_seqscan = off set enable_hashjoin = off as $$
  select e.drama_id, e.published_at from unnest(p_dramas, p_numbers) as want (drama, number) join app.episodes e on e.drama_id = want.drama and e.number = want.number
    where e.state = 'published' and not e.held $$;
create function app.kinds_of(p_dramas uuid[]) returns table (id uuid, title text, channel_id uuid, language text, genres text[]) language sql stable security definer rows 200
set search_path = '' set enable_seqscan = off as $$
  select d.id, d.title, d.channel_id, d.language, d.genres from app.dramas d where d.id = any (p_dramas) and d.state = 'published' and not d.held $$;
revoke all on function app.dramas_of(uuid[]), app.next_out(uuid[], integer[]), app.kinds_of(uuid[]) from public;
grant execute on function app.dramas_of(uuid[]), app.next_out(uuid[], integer[]), app.kinds_of(uuid[]) to app_user;
