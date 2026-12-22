alter table app.data_map no force row level security;
delete from app.data_map where relation = 'robots';
alter table app.data_map force row level security;
drop function app.cards(uuid[], uuid[], bigint[], text[], text[], text[], text[], uuid[]);
create function app.cards(p_viewer uuid[], p_id uuid[], p_ms bigint[], p_list text[], p_dramas text[], p_places text[], p_covers text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_counted bigint := (extract(epoch from now()) * 1000)::bigint - 604800000;
begin
  if cardinality(p_id) > 5000 then raise exception 'batch too large' using errcode = '22023'; end if;
  for i in 1..2 loop
    begin
      insert into app.watch_cards (happened, id, viewer_id, list, dramas, places, covers)
        select to_timestamp(ms / 1000.0), id, app.watch_name(v, ms), l, d::uuid[], p::smallint[], c::smallint[] from unnest(p_viewer, p_id, p_ms, p_list, p_dramas, p_places, p_covers) as x(v, id, ms, l, d, p, c)
          where ms > v_counted;
      exit;
    exception when check_violation then if i = 2 then raise; end if;
    end;
  end loop;
end $$;
revoke all on function app.cards(uuid[], uuid[], bigint[], text[], text[], text[], text[]) from public;
grant execute on function app.cards(uuid[], uuid[], bigint[], text[], text[], text[], text[]) to app_user;
alter table app.watch_cards drop column source;
alter table app.watch_rolls drop column unknown;
alter table app.rank_inputs add column shows_28 integer not null default 0;
alter table app.rank_days add column shows integer not null default 0;
create view app.viewer_shows with (security_invoker = true) as
  select day, viewer_id, subject_id as drama_id from app.watch_viewers where kind = 'shown';
grant select on app.viewer_shows to app_worker;
alter table app.feed_lists drop column shares;
alter table app.day_counts no force row level security;
delete from app.day_counts where kind = 'trial';
alter table app.day_counts force row level security;
alter table app.day_counts drop constraint day_counts_kind_check, add constraint day_counts_kind_check
  check (kind in ('share', 'cover', 'region', 'first', 'shown', 'wall_seen', 'wall_tapped', 'tell_me', 'card_seen', 'card_tapped', 'start_intent', 'comments_opened'));
drop table app.trials, app.rank_runs;
drop index app.marks_recent_idx, app.reports_recent_idx;
create or replace view app.viewer_marks with (security_invoker = true) as
  select account_id as viewer_id, target_id as drama_id, 'hide'::text as kind, created_at as made_at from app.hides
  where kind = 'drama' and reason is distinct from 'seen';
drop view app.viewer_days;
create view app.viewer_days with (security_invoker = true) as
  select w.day, w.viewer_id, e.drama_id, e.number, w.watched_ms::bigint as watched_ms,
    least(1000, w.played_ms::bigint * 1000 / m.duration_ms)::integer as share
  from app.watch_viewers w
  join app.episodes e on e.id = w.subject_id
  join app.media_assets m on m.id = e.media_id
  where w.kind = 'play';
grant select on app.viewer_days to app_worker;
alter table app.accounts alter column id set default gen_random_uuid();
drop table app.robots;
