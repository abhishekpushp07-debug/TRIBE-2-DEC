-- VD-403, VD-404 · The ranking reads what people really do and leaves out who is no person; every new drama gets one trial of 500 shows.

-- Safety takes a viewer out of the counts with a row here (VD-507, VD-723). The ranking then counts anew what it counted with him.
create table app.robots (
  viewer_id uuid primary key,                                             -- an account or a guest; a guest has no row to point at
  marked_at timestamptz not null default now(),
  counted   boolean not null default false                                -- the ranking has counted without him since
);
create index robots_new_idx on app.robots (marked_at) where not counted;

-- An id tells when it was made, so the ranking knows a new viewer without a look at anybody's row: guests get theirs from the API.
alter table app.accounts alter column id set default uuidv7();

-- One row for each viewer, episode and day it was watched on (0041), and when his id was made; no date in it means long ago. A guest who
-- signed in is his account, so nobody is two people, and a creator who watched as a guest is still the creator.
drop view app.viewer_days;
create view app.viewer_days with (security_invoker = true) as
  select w.day, coalesce(j.account_id, w.viewer_id) as viewer_id, e.drama_id, e.number, w.watched_ms::bigint as watched_ms,
    least(1000, w.played_ms::bigint * 1000 / m.duration_ms)::integer as share,
    least(coalesce(uuid_extract_timestamp(w.viewer_id), '-infinity'), case when j.account_id is not null then coalesce(uuid_extract_timestamp(j.account_id), '-infinity') end) as began
  from app.watch_viewers w
  join app.episodes e on e.id = w.subject_id
  join app.media_assets m on m.id = e.media_id
  left join app.watch_joins j on j.guest_id = w.viewer_id
  where w.kind = 'play' and not exists (select from app.robots r where r.viewer_id = w.viewer_id)
    and (j.account_id is null or (j.account_id <> e.owner_id and not exists (select from app.robots r where r.viewer_id = j.account_id)
      and not exists (select from app.watch_viewers a where a.day = w.day and a.viewer_id = j.account_id and a.subject_id = w.subject_id and a.kind = 'play')));
grant select on app.viewer_days to app_worker;
-- Likes and follows (0030), shares (0034), hides (0042) and reports (0035), each as a mark on a drama. A share knows its sender for two days
-- and its day only. The follow of a channel says nothing about one drama.
create or replace view app.viewer_marks with (security_invoker = true) as
  select coalesce(j.account_id, x.viewer_id) as viewer_id, coalesce(e.drama_id, x.target_id) as drama_id, x.kind, x.made_at
  from (
    select account_id as viewer_id, target_id, kind, created_at as made_at from app.marks where kind in ('like', 'follow')
    union all
    select viewer_id, target_id, 'share', day::timestamp at time zone 'Asia/Kolkata' from app.shares where counted and viewer_id is not null
    union all
    select account_id, target_id, 'hide', created_at from app.hides where kind = 'drama' and reason is distinct from 'seen'
    union all
    select coalesce(reporter_id, viewer_id), target_id, 'report', created_at from app.reports where target_kind in ('drama', 'episode')) x
  left join app.episodes e on e.id = x.target_id
  left join app.watch_joins j on j.guest_id = x.viewer_id
  where not exists (select from app.robots r where r.viewer_id = x.viewer_id) and (j.account_id is null or not exists (select from app.robots r where r.viewer_id = j.account_id));
-- The marks of the last days, among all there ever were. The rows lie in the order of their time, so a few pages of index are enough.
create index marks_recent_idx on app.marks using brin (created_at) with (pages_per_range = 16, autosummarize = on);
create index reports_recent_idx on app.reports using brin (created_at) with (pages_per_range = 16, autosummarize = on);

-- Up to when the records were counted that a job of the feed last worked with. While the rollup is late, so is this.
create table app.rank_runs (
  job        text primary key check (job in ('inputs', 'trials')),
  counted_to timestamptz not null
);

-- The trial of a drama. share: the part of all viewers it is for at this moment; a viewer belongs to it when his draw (0041) is below.
-- most: the largest share so far. A show counts when the draw is below that, once for each person and India day: the rollup keeps
-- the number in app.day_counts under 'trial'.
create table app.trials (
  drama_id uuid primary key references app.dramas (id) on delete cascade,
  state    text not null check (state in ('open', 'done', 'copy')),       -- copy: this video had its trial under another drama
  share    double precision not null default 0 check (share between 0 and 1),
  most     double precision not null default 0 check (most between 0 and 1),
  shows    integer not null default 0,                                    -- as counted when share was set
  due      date,                                                          -- places are short: the day by which it should have its shows
  shows_2d integer,                                                       -- shows 48 hours after the release
  ended_at timestamptz
);
create index trials_open_idx on app.trials (drama_id) where state = 'open';
alter table app.day_counts drop constraint day_counts_kind_check, add constraint day_counts_kind_check
  check (kind in ('share', 'cover', 'region', 'first', 'shown', 'trial', 'wall_seen', 'wall_tapped', 'tell_me', 'card_seen', 'card_tapped', 'start_intent', 'comments_opened'));
-- The list "trial" says beside each drama for which share of the viewers it is.
alter table app.feed_lists no force row level security;                   -- or the delete would find no row
delete from app.feed_lists where kind = 'trial';
alter table app.feed_lists force row level security;
alter table app.feed_lists add column shares double precision[], add check ((shares is not null) = (kind = 'trial') and coalesce(cardinality(shares) = cardinality(dramas), true));
drop view app.viewer_shows;
alter table app.rank_days drop column shows;
alter table app.rank_inputs drop column shows_28;

-- Cards and signals of dramas that do not exist: they count for nobody.
alter table app.watch_rolls add column unknown bigint not null default 0;
-- Where a guest's cards came from: the API's code for his network under the code of the day (0019), so a thousand made-up guests behind one
-- address are one person of a trial, and nobody finds the address or follows it to the next day. Null for members.
alter table app.watch_cards add column source uuid;
drop function app.cards(uuid[], uuid[], bigint[], text[], text[], text[], text[]);
create function app.cards(p_viewer uuid[], p_id uuid[], p_ms bigint[], p_list text[], p_dramas text[], p_places text[], p_covers text[], p_source uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_counted bigint := (extract(epoch from now()) * 1000)::bigint - 604800000;
begin
  if cardinality(p_id) > 5000 then raise exception 'batch too large' using errcode = '22023'; end if;
  for i in 1..2 loop
    begin
      insert into app.watch_cards (happened, id, viewer_id, list, dramas, places, covers, source)
        select to_timestamp(ms / 1000.0), id, app.watch_name(v, ms), l, d::uuid[], p::smallint[], c::smallint[], case when s is not null then app.day_code(s, app.india_day(ms)) end
          from unnest(p_viewer, p_id, p_ms, p_list, p_dramas, p_places, p_covers, p_source) as x(v, id, ms, l, d, p, c, s) where ms > v_counted;
      exit;
    exception when check_violation then if i = 2 then raise; end if;
    end;
  end loop;
end $$;

alter table app.robots    enable row level security; alter table app.robots    force row level security;
alter table app.rank_runs enable row level security; alter table app.rank_runs force row level security;
alter table app.trials    enable row level security; alter table app.trials    force row level security;
create policy robots_worker    on app.robots    for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy robots_erase     on app.robots    for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
create policy rank_runs_worker on app.rank_runs for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy rank_runs_staff  on app.rank_runs for select to app_user using ((select app.has_role('reviewer', 'senior', 'admin')));
create policy trials_worker    on app.trials    for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy trials_owner     on app.trials    for select to app_user using (exists (select from app.dramas d where d.id = drama_id and d.owner_id = (select app.me())));
revoke all on function app.cards(uuid[], uuid[], bigint[], text[], text[], text[], text[], uuid[]) from public;
grant execute on function app.cards(uuid[], uuid[], bigint[], text[], text[], text[], text[], uuid[]) to app_user;
grant select, insert, update, delete on app.robots, app.rank_runs, app.trials to app_worker;
grant select on app.rank_runs to app_user;
grant select (drama_id, state, shows, due, ended_at) on app.trials to app_user;
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, why) values ('robots', 'viewer_id = $1', 0, 'viewers whose plays and marks count nowhere');
alter table app.data_map force row level security;
