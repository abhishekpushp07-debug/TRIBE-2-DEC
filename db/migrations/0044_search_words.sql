-- VD-416 to VD-419 · The words people type: a member's own searches, for his eyes only; marks that count different people
-- without naming them; and the two public lists of words that the worker makes from those marks.

-- One row for each word a member keeps, with the last time he typed it. A single word he removed leaves a row without the
-- word for 8 days, so that the same search from a phone that was offline finds a later time here and stays out.
create table app.searches (
  account_id uuid not null references app.accounts (id) on delete cascade,
  sign       bytea not null,                                              -- the word under the secret below
  word       text check (char_length(word) between 1 and 100),
  at         timestamptz not null,
  primary key (account_id, sign)
);
-- away holds the times whose searches are not kept: a cleared hour, a pause, and a pause that lasts is one without an end.
-- One question, "is this time in it?", so answers all three, however late a search arrives. months: erase what is older.
create table app.search_settings (
  account_id uuid primary key references app.accounts (id) on delete cascade,
  away       tstzmultirange not null default '{}',
  months     smallint check (months in (3, 18, 36))
);
-- The one secret under which accounts and words are signed. No login reads it.
create table app.search_secret (
  one    boolean primary key default true check (one),
  secret bytea not null default uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid())
);
insert into app.search_secret default values;
create function app.search_sign(p_text text) returns bytea language sql stable security definer set search_path = '' as $$
  select sha256(secret || convert_to(p_text, 'UTF8')) from app.search_secret $$;

-- One mark for a word, a person and a day. The nine parts are used in turn, one for each India day, so the day that is over
-- 8 days old goes in one stroke. person is a sign and leads to nobody without the secret; the same for every word, so that
-- an account's marks can be erased with it.
create table app.search_marks (
  slot     smallint not null,
  day      date not null,
  language text not null check (language in ('hi', 'en', 'bn', 'te', 'mr', 'ta', 'ur', 'gu', 'kn', 'or', 'ml', 'pa', 'as', 'bho')),
  word     text not null,                                                 -- its key (0043): every spelling counts for one word
  person   bytea not null,
  typed    text not null,
  empty    boolean not null,                                              -- nothing was found for it
  primary key (day, language, word, person, slot) include (empty)
) partition by list (slot);
do $$ begin
  for i in 0..8 loop
    execute format('create table app.search_marks_%s partition of app.search_marks for values in (%s)', i, i);
    execute format('alter table app.search_marks_%s enable row level security, force row level security', i);
    execute format('create policy closed on app.search_marks_%s for select to app_worker using ((select app.worker_id()) is not null)', i);
  end loop;
end $$;
create function app.mark_slot(p_day date) returns smallint language sql immutable strict parallel safe set search_path = '' as $$
  select ((p_day - date '2026-01-01') % 9)::smallint $$;

-- How many different people typed a word on a day, counted from the marks by the worker; words of fewer than 3 are left out.
create table app.search_counts (
  day      date not null,
  language text not null,
  word     text not null,
  typed    text not null,                                                 -- its most usual spelling
  people   integer not null,
  empty    integer not null,                                              -- those of them who found nothing
  primary key (day, language, word)
);
-- What the API shows: one row for each list and language. A line names the dramas or channels behind it, and the API leaves it
-- out as soon as too few of them may be shown. 'named' is the worker's own: the titles and channels of a language, read once an
-- hour, which every list of suggestions begins with.
create table app.word_lists (
  kind     text not null check (kind in ('named', 'suggest', 'trending')),
  language text not null check (language in ('hi', 'en', 'bn', 'te', 'mr', 'ta', 'ur', 'gu', 'kn', 'or', 'ml', 'pa', 'as', 'bho')),
  made_at  timestamptz not null,
  lines    jsonb not null,
  primary key (kind, language)
);
-- Words that staff took out of both lists, by their key: every spelling of them is out, in every language.
create table app.words_out (
  word   text primary key check (word <> ''),
  typed  text not null,
  by_ref text not null,
  reason text not null,
  at     timestamptz not null default now()
);
create function app.word_is_out(p_word text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from app.words_out o where position(' ' || o.word || ' ' in ' ' || p_word || ' ') > 0 or replace(o.word, ' ', '') = replace(p_word, ' ', '')) $$;

-- Keeps what the caller typed, p_ago seconds ago, unless that time is away or a week back. A word of the last day is also
-- counted: once for each person, never for an account younger than 3 days, and only when p_words names it by a key.
create function app.keep_searches(p_language text, p_typed text[], p_words text[], p_ago integer[], p_empty boolean[]) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_me constant uuid := app.me();
  v_away tstzmultirange;
begin
  if v_me is null then raise exception 'no session' using errcode = '42501'; end if;
  if cardinality(p_typed) > 50 then raise exception 'too many' using errcode = '22023'; end if;
  -- A clear on another phone waits for this, or this for it: no search slips in between.
  perform pg_advisory_xact_lock(hashtextextended(v_me::text, 44));
  select coalesce((select away from app.search_settings where account_id = v_me), '{}') into v_away;
  if upper_inf(v_away) then return; end if;                               -- paused: not even what was typed before
  with sent as (
    select t.typed, t.word, t.empty, now() - t.ago * interval '1 second' as at from unnest(p_typed, p_words, p_ago, p_empty) as t (typed, word, ago, empty)
  ), kept as materialized (
    select distinct on (typed) * from sent where typed <> '' and at > now() - interval '7 days' and not v_away @> at order by typed, at desc
  ), own as (
    insert into app.searches as s (account_id, sign, word, at) select v_me, app.search_sign(typed), typed, at from kept
    on conflict (account_id, sign) do update set word = excluded.word, at = excluded.at where excluded.at > s.at
  )
  insert into app.search_marks (slot, day, language, word, person, typed, empty)
    select distinct on (word) app.mark_slot(app.india_day()), app.india_day(), p_language, word, app.search_sign(v_me::text), typed, empty
    from kept where word <> '' and at > now() - interval '1 day' and (select created_at < now() - interval '3 days' from app.accounts where id = v_me)
    order by word, at desc on conflict do nothing;
end $$;
create function app.india_day() returns date language sql stable parallel safe set search_path = '' as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- Adds a time to what is away and forgets what is over a week back: a search that old is refused anyway.
create function app.search_away(p_account uuid, p_add tstzmultirange, p_less tstzmultirange) returns void language sql set search_path = '' as $$
  insert into app.search_settings as s (account_id, away) values (p_account, p_add)
  on conflict (account_id) do update set away = (s.away - p_less + p_add) * tstzmultirange(tstzrange(now() - interval '8 days', null)) $$;
-- Removes one word, or everything typed since p_since ago; without either, everything.
create function app.clear_searches(p_since interval, p_word text) returns void language plpgsql security definer set search_path = '' as $$
declare v_me constant uuid := app.me();
begin
  if v_me is null then raise exception 'no session' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_me::text, 44));
  if p_word is not null then
    insert into app.searches (account_id, sign, at) values (v_me, app.search_sign(p_word), now()) on conflict (account_id, sign) do update set word = null, at = now();
    return;
  end if;
  delete from app.searches where account_id = v_me and word is not null and (p_since is null or at > now() - p_since);
  perform app.search_away(v_me, tstzmultirange(tstzrange(now() - p_since, now(), '[]')), '{}');
end $$;
create function app.pause_searches(p_paused boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v_me constant uuid := app.me();
begin
  if v_me is null then raise exception 'no session' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_me::text, 44));
  if p_paused then perform app.search_away(v_me, tstzmultirange(tstzrange(now(), null)), '{}');
  else perform app.search_away(v_me, '{}', tstzmultirange(tstzrange(now(), null, '()'))); end if;
end $$;

-- The marks and counts of days before p_first. A part that holds nothing newer is emptied whole.
create function app.drop_marks(p_first date) returns void language plpgsql security definer set search_path = '' as $$
declare v_old boolean; v_new boolean;
begin
  for i in 0..8 loop
    select exists (select from app.search_marks where slot = i and day < p_first), exists (select from app.search_marks where slot = i and day >= p_first) into v_old, v_new;
    if v_old and v_new then delete from app.search_marks where slot = i and day < p_first;
    elsif v_old then execute format('truncate app.search_marks_%s', i); end if;
  end loop;
  delete from app.search_counts where day < p_first;
end $$;
-- Everything the search holds about an account.
create function app.forget_searches(p_account uuid) returns void language sql security definer set search_path = '' as $$
  delete from app.searches where account_id = p_account;
  delete from app.search_settings where account_id = p_account;
  delete from app.search_marks where person = app.search_sign(p_account::text) $$;

-- For each word whether one title, channel or genre holds it (p_named), and the most watched of the dramas a search for it
-- shows (p_any). asked_by_worker is settled while the query is planned, as asked_by_api is in 0043.
create function app.asked_by_worker() returns boolean language sql immutable parallel safe set search_path = '' as $$ select session_user = 'app_worker' $$;
create function app.words_behind(p_named tsquery[], p_any tsquery[], p_limit integer) returns table (place integer, named boolean, dramas uuid[], watched bigint)
language sql stable security definer set search_path = '' set enable_seqscan = off set jit = off as $$
  select n, exists (select from app.search_dramas s where s.words @@ p_named[n] and not s.adult) or exists (select from app.search_channels c where c.words @@ p_named[n]), found.dramas, coalesce(found.watched, 0)
  from generate_subscripts(p_any, 1) n cross join lateral (
    select array_agg(x.drama_id order by x.rank desc, x.drama_id) as dramas, max(x.rank) as watched from app.search_scan(p_any[n], null, 'watched', false, null, null, p_limit, false) x) found $$;

alter table app.searches        enable row level security; alter table app.searches        force row level security;
alter table app.search_settings enable row level security; alter table app.search_settings force row level security;
alter table app.search_secret   enable row level security; alter table app.search_secret   force row level security;
alter table app.search_marks    enable row level security; alter table app.search_marks    force row level security;
alter table app.search_counts   enable row level security; alter table app.search_counts   force row level security;
alter table app.word_lists      enable row level security; alter table app.word_lists      force row level security;
alter table app.words_out       enable row level security; alter table app.words_out       force row level security;
create policy searches_own on app.searches        for select to app_user using (account_id = (select app.me()));
create policy settings_own on app.search_settings for all    to app_user using (account_id = (select app.me())) with check (account_id = (select app.me()));
create policy lists_public on app.word_lists      for select to app_user using (kind in ('suggest', 'trending'));
create policy searches_worker on app.searches        for all    to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy settings_worker on app.search_settings for select to app_worker using ((select app.worker_id()) is not null);
create policy marks_worker    on app.search_marks    for select to app_worker using ((select app.worker_id()) is not null);
create policy counts_worker   on app.search_counts   for all    to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy lists_worker    on app.word_lists      for all    to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy out_worker      on app.words_out       for all    to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
-- The functions above run as the migrator, which row security binds too: only for the API's and the worker's own logins, and
-- for the API only about the account of its session.
create policy searches_write on app.searches        for all    to owner_migrator using (account_id = (select app.me()) or session_user = 'app_worker') with check (account_id = (select app.me()));
create policy settings_write on app.search_settings for all    to owner_migrator using (account_id = (select app.me()) or session_user = 'app_worker') with check (account_id = (select app.me()));
create policy secret_read    on app.search_secret   for select to owner_migrator using (one and session_user in ('app_user', 'app_worker'));
create policy marks_write    on app.search_marks    for insert to owner_migrator with check (session_user = 'app_user');
create policy marks_end      on app.search_marks    for delete to owner_migrator using (session_user = 'app_worker');
create policy marks_read     on app.search_marks    for select to owner_migrator using (session_user = 'app_worker');
create policy counts_end     on app.search_counts   for all    to owner_migrator using (session_user = 'app_worker') with check (session_user = 'app_worker');
create policy out_read       on app.words_out       for select to owner_migrator using (word <> '');
create policy accounts_age   on app.accounts        for select to owner_migrator using (id = (select app.me()));
create policy dramas_count   on app.search_dramas   for select to owner_migrator using (app.asked_by_worker());
create policy channels_count on app.search_channels for select to owner_migrator using (app.asked_by_worker());
revoke all on function app.search_sign(text), app.mark_slot(date), app.word_is_out(text), app.keep_searches(text, text[], text[], integer[], boolean[]), app.india_day(), app.asked_by_worker(),
  app.search_away(uuid, tstzmultirange, tstzmultirange), app.clear_searches(interval, text), app.pause_searches(boolean), app.drop_marks(date), app.forget_searches(uuid), app.words_behind(tsquery[], tsquery[], integer) from public;
grant execute on function app.word_is_out(text), app.keep_searches(text, text[], text[], integer[], boolean[]), app.clear_searches(interval, text), app.pause_searches(boolean) to app_user;
grant execute on function app.word_is_out(text), app.mark_slot(date), app.drop_marks(date), app.forget_searches(uuid), app.words_behind(tsquery[], tsquery[], integer) to app_worker;
grant select on app.searches, app.search_settings, app.word_lists to app_user;
grant insert (account_id, months), update (months) on app.search_settings to app_user;
grant select, delete on app.searches to app_worker;
grant select on app.search_settings, app.search_marks to app_worker;
grant select, insert, update, delete on app.search_counts to app_worker;
grant select, insert, update on app.word_lists, app.words_out to app_worker;
