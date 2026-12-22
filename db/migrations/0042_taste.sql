-- VD-405, VD-407, VD-408, VD-422 · What one viewer said and did, as his own feed and his row "continue watching" read it.

-- "Not interested" in a drama or a channel. The natural key makes every tap repeatable. No foreign key on the target: a
-- released drama is never deleted, and the API writes only what the viewer can see.
create table app.hides (
  account_id uuid not null references app.accounts (id) on delete cascade,
  target_id  uuid not null,
  kind       text not null check (kind in ('drama', 'channel')),
  reason     text check (reason in ('seen', 'kind', 'language', 'quality')),
  created_at timestamptz not null default now(),
  primary key (account_id, target_id)
);
create index hides_ranking_idx on app.hides (created_at) where kind = 'drama' and reason is distinct from 'seen';

-- The answers to "which languages, which kinds": nothing chosen is an answer too. chosen_at is the phone's time of the tap.
create table app.choices (
  account_id uuid primary key references app.accounts (id) on delete cascade,
  languages  text[] not null check (cardinality(languages) <= 5),
  genres     text[] not null check (cardinality(genres) <= 5),
  chosen_at  timestamptz not null
);

-- A card taken out of "continue watching": away until a place newer than seq is written. The history keeps the drama.
create table app.continue_removed (
  account_id uuid not null references app.accounts (id) on delete cascade,
  drama_id   uuid not null,
  seq        bigint not null,
  primary key (account_id, drama_id)
);

do $$ declare t text; begin
  foreach t in array array['hides', 'choices', 'continue_removed'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format('create policy %I on app.%I for all to app_user using (account_id = (select app.me())) with check (account_id = (select app.me()))', t || '_own', t);
    execute format('create policy %I on app.%I for select to app_worker using ((select app.worker_id()) is not null)', t || '_worker', t);
    execute format('grant select, insert, update, delete on app.%I to app_user', t);
    execute format('grant select on app.%I to app_worker', t);
  end loop;
end $$;

-- The places of a viewer that no cleared, removed or paused time of his covers (0019). seq is when he watched, so a record that
-- comes late from another phone brings nothing back. Whoever changes how history is cleared changes this view.
create view app.viewer_places with (security_invoker = true) as
  select w.viewer_id, w.episode_id, w.position_ms, w.finished, w.seq from app.watch_state w
  where not exists (select from app.watch_spans s where s.viewer_id = w.viewer_id and w.seq >= s.from_ms and w.seq < s.until_ms
    and (s.episodes is null or w.episode_id = any (s.episodes)));
-- What a viewer liked, followed or found by searching: kind is 'like', 'follow' or 'search', about a drama or a channel.
-- None are kept yet.
create view app.taste_signals with (security_invoker = true) as
  select null::uuid as account_id, null::text as kind, null::uuid as drama_id, null::uuid as channel_id, null::timestamptz as made_at where false;
grant select on app.viewer_places, app.taste_signals to app_user;
-- Ruling 25: what somebody did steers his feed only after his yes. Nobody can say yes yet, and no answer is a no.
create function app.history_allowed() returns boolean language sql stable set search_path = '' as $$ select false $$;
revoke all on function app.history_allowed() from public;
grant execute on function app.history_allowed() to app_user;

-- The ranking hears of hides (0041), but not of a drama somebody only knew already.
create or replace view app.viewer_marks with (security_invoker = true) as
  select account_id as viewer_id, target_id as drama_id, 'hide'::text as kind, created_at as made_at from app.hides
  where kind = 'drama' and reason is distinct from 'seen';
