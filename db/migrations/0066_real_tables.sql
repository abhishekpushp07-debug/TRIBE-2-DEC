-- Where the feed's questions meet the tables that answer them. 0040 to 0042 named the questions before anything could.

-- What people said of a drama, for the ranking's worker. A heart or a share of an episode is one for its drama; one for a
-- comment or a channel is none. A share knows its day, and its person for the three days the ranking counts anew.
create or replace view app.viewer_marks with (security_invoker = true) as
  select said.viewer_id, d.id as drama_id, said.kind, said.made_at
  from (
    select account_id, target_id, kind, created_at from app.marks where kind in ('like', 'follow')
    union all
    select viewer_id, target_id, 'share', day::timestamp at time zone 'Asia/Kolkata' from app.shares where counted and viewer_id is not null
    union all
    select coalesce(reporter_id, viewer_id), target_id, 'report', created_at from app.reports where target_kind in ('drama', 'episode')
    union all
    select account_id, target_id, 'hide', created_at from app.hides where kind = 'drama' and reason is distinct from 'seen'
  ) said (viewer_id, target_id, kind, made_at)
  left join app.episodes e on e.id = said.target_id
  join app.dramas d on d.id = coalesce(e.drama_id, said.target_id);
-- The marks lie in the order they were made, so three days of them are found without a key for each.
create index marks_made_idx on app.marks using brin (created_at timestamptz_minmax_multi_ops);

-- The dramas whose whole title the caller typed, from his last twenty searches. The rows of the search are closed to every
-- login (0043). Only the plain form of a title is compared: the key of a word costs five times as much, and this is asked
-- with every order.
create function app.titles_typed() returns table (drama_id uuid, typed_at timestamptz) language sql stable security definer set search_path = '' as $$
  select d.drama_id, s.at
  from (select word, at from app.searches where account_id = (select app.me()) and word is not null order by at desc limit 20) s
  cross join lateral (select x.drama_id from app.search_dramas x
    where not x.adult and x.words @@ app.lexeme('!' || app.search_sound(s.word, app.search_rule(), 19)) limit 5) d $$;
revoke all on function app.titles_typed() from public;
grant execute on function app.titles_typed() to app_user;
-- What a viewer liked, followed or found by searching. A follow is about a drama or a channel.
create or replace view app.taste_signals with (security_invoker = true) as
  select m.account_id, m.kind, coalesce(e.drama_id, d.id) as drama_id, c.id as channel_id, m.created_at as made_at
  from app.marks m
  left join app.dramas d on d.id = m.target_id
  left join app.episodes e on e.id = m.target_id
  left join app.channels c on c.id = m.target_id
  where m.kind in ('like', 'follow') and coalesce(e.drama_id, d.id, c.id) is not null
  union all
  select (select app.me()), 'search', t.drama_id, null, t.typed_at from app.titles_typed() t;

-- Ruling 25: what somebody did steers his feed only after his yes to suggestions (0038). No answer is a no.
create or replace function app.history_allowed() returns boolean language sql stable security definer set search_path = '' as $$
  select app.may_use((select app.me()), 'suggestions') $$;

-- The house shelf is set by staff with the role editor. Each save leaves its line in the staff log: the language and the revision.
alter table app.staff_roles drop constraint staff_roles_role_check,
  add constraint staff_roles_role_check check (role in ('reviewer', 'senior', 'child_safety', 'admin', 'editor'));
create or replace function app.edits_picks() returns boolean language sql stable set search_path = '' as $$ select app.has_role('editor') $$;
create function app.log_shelf() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform app.log_act('picks.set', null, app.me(), new.language || '_' || new.revision); return null; end $$;
revoke all on function app.log_shelf() from public;
create trigger log_shelf after insert or update on app.pick_shelves for each row when (session_user = 'app_user') execute function app.log_shelf();

-- A grant and its lines are the record of what was given and paid. Closing an account takes the person out of it and never a
-- line (0021): 0039 deleted both.
alter table app.data_map no force row level security;
update app.data_map set sets = 'account_id = null', why = 'the record of what was given and paid, without the person' where relation = 'grants';
update app.data_map set days = null, why = 'the lines of that record; they name nobody' where relation = 'grant_events';
alter table app.data_map force row level security;
