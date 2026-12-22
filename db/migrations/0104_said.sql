-- VD-110.04, VD-110.11 · What was said of a drama is kept beside what is true of it. It is rated as high as the highest of what
-- was said of it and of its episodes, and a no to AI covers the videos it was said of: a later one asks again.
alter table app.dramas
  add column own_rating      text check (own_rating in ('U', 'UA7', 'UA13', 'UA16')), -- said of the drama itself, by its creator or by staff
  add column own_descriptors text[] not null default '{}',
  add column ai_said_at      timestamptz;                                              -- when ai_made was last answered
alter table app.episodes
  add column ai_asked_at     timestamptz;                                              -- when its creator began to send a video that needs the answer again

-- Before the first release every episode counts, and one that is hidden or taken away no longer does. After it the rating only
-- rises, by what is out.
create function app.whole_rating(p app.dramas, out rating text, out descriptors text[]) language sql stable set search_path = '' as $$
  with said as (select case when p.published_at is null then p.own_rating else p.rating end as rating,
      case when p.published_at is null then p.own_descriptors else p.descriptors end as descriptors),
    parts as (select e.rating, e.descriptors from app.episodes e where e.drama_id = p.id and e.rating is not null
      and (e.state = 'published' or p.published_at is null and e.state in ('draft', 'scheduled')))
  select (select x.rating from (select rating from said union all select rating from parts) x order by app.rating_rank(x.rating) desc limit 1),
    s.descriptors || array(select unnest(descriptors) from parts except select unnest(s.descriptors) order by 1)
  from said s $$;

-- A statement says only what it names. After guard_details, so a floor set by staff counts as said.
create function app.say_rating() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_argv[0] = 'rating' then
    new.own_rating := new.rating; new.rating := (app.whole_rating(new)).rating;
  else
    new.own_descriptors := new.descriptors; new.descriptors := (app.whole_rating(new)).descriptors;
  end if;
  return new;
end $$;

-- What went out once is never rated lower again. Two who rate at once take turns, so each sees the episode of the other.
create or replace function app.lift_rating() returns trigger language plpgsql set search_path = '' as $$
declare v_drama uuid := coalesce(new.drama_id, old.drama_id);
begin
  if tg_op = 'UPDATE' and old.published_at is not null and session_user = 'app_user' and app.rating_rank(new.rating) < app.rating_rank(old.rating) then
    raise exception 'the rating only rises' using errcode = 'TR006', detail = jsonb_build_object('path', 'rating', 'code', 'final');
  end if;
  perform from app.dramas where id = v_drama for no key update;
  update app.dramas d set (rating, descriptors) = (w.rating, w.descriptors) from app.dramas o, app.whole_rating(o) w
    where d.id = v_drama and o.id = d.id and (d.rating, d.descriptors) is distinct from (w.rating, w.descriptors)
      -- A planned drama cannot be without a rating, so it keeps the one it has.
      and (d.state <> 'scheduled' or w.rating = 'U' or w.rating is not null and cardinality(w.descriptors) > 0);
  return null;
end $$;

-- The answer of before counts for the videos of before. Forced row security would hide the rows.
alter table app.dramas no force row level security; alter table app.episodes no force row level security;
update app.dramas set own_rating = rating, own_descriptors = descriptors, ai_said_at = case when ai_made is not null then now() end;
update app.dramas d set (rating, descriptors) = (w.rating, w.descriptors) from app.dramas o, app.whole_rating(o) w
  where o.id = d.id and d.published_at is null and d.state <> 'scheduled' and (d.rating, d.descriptors) is distinct from (w.rating, w.descriptors);
alter table app.dramas force row level security; alter table app.episodes force row level security;

create trigger say_rating before insert or update of rating, rating_floor on app.dramas for each row
  when (pg_trigger_depth() = 0) execute function app.say_rating('rating');
create trigger say_reasons before insert or update of descriptors on app.dramas for each row
  when (pg_trigger_depth() = 0) execute function app.say_rating('descriptors');
drop trigger lift_rating on app.episodes;
create trigger lift_rating after update of state, rating, descriptors on app.episodes for each row
  when (new.rating is not null or old.rating is not null) execute function app.lift_rating();
create trigger lift_rating_less after delete on app.episodes for each row when (old.rating is not null) execute function app.lift_rating();

-- A yes covers everything that comes later. A no covers the videos that were on their way when it was said: one that takes the
-- place of another, or comes to a drama that has been out, asks again.
create function app.ai_said() returns trigger language plpgsql set search_path = '' as $$
begin
  new.ai_said_at := case when new.ai_made is not null then now() end;
  return new;
end $$;
create trigger ai_said before insert or update of ai_made on app.dramas for each row execute function app.ai_said();
create function app.ask_ai() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.media_id is not null or exists (select from app.dramas d where d.id = new.drama_id and d.published_at is not null) then
    new.ai_asked_at := (select m.created_at from app.media_assets m where m.id = new.media_id);
  end if;
  return new;
end $$;
create trigger ask_ai before update of media_id on app.episodes for each row
  when (session_user in ('app_user', 'app_worker') and new.media_id is distinct from old.media_id) execute function app.ask_ai();
create function app.ai_asked(p app.dramas) returns boolean language sql stable set search_path = '' as $$
  select p.ai_made is false and exists (select from app.episodes e where e.drama_id = p.id and e.ai_asked_at > p.ai_said_at) $$;

-- Nothing goes out before the answer.
create function app.guard_answer() returns trigger language plpgsql set search_path = '' as $$
declare v_drama uuid := case tg_table_name when 'dramas' then new.id else (to_jsonb(new) ->> 'drama_id')::uuid end;
begin
  if not exists (select from app.dramas d where d.id = v_drama and app.ai_asked(d)) then return new; end if;
  if session_user = 'app_user' then raise exception 'say whether AI made the new video' using errcode = 'TS007', detail = '{"path": "ai_made", "code": "missing"}'; end if;
  return null;                                                             -- the worker's release round passes over this one
end $$;
create trigger guard_answer before update of state on app.dramas for each row
  when (session_user in ('app_user', 'app_worker') and old.state <> new.state and new.state in ('scheduled', 'published')) execute function app.guard_answer();
create trigger guard_answer before update of state on app.episodes for each row
  when (session_user in ('app_user', 'app_worker') and old.state <> new.state and new.state in ('scheduled', 'published')) execute function app.guard_answer();
