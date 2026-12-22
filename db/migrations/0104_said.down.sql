-- Every rating stays as high as it is.
drop trigger guard_answer on app.episodes;
drop trigger guard_answer on app.dramas;
drop function app.guard_answer();
drop function app.ai_asked(app.dramas);
drop trigger ask_ai on app.episodes;
drop function app.ask_ai();
drop trigger ai_said on app.dramas;
drop function app.ai_said();
drop trigger lift_rating_less on app.episodes;
drop trigger lift_rating on app.episodes;
create or replace function app.lift_rating() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.published_at is not null and session_user = 'app_user' and app.rating_rank(new.rating) < app.rating_rank(old.rating) then
    raise exception 'the rating only rises' using errcode = 'TR006', detail = jsonb_build_object('path', 'rating', 'code', 'final');
  end if;
  update app.dramas d set rating = new.rating, descriptors = array(select distinct unnest(d.descriptors || new.descriptors) order by 1)
    where d.id = new.drama_id and new.state = 'published' and app.rating_rank(d.rating) < app.rating_rank(new.rating);
  return null;
end $$;
create trigger lift_rating after update of state, rating on app.episodes for each row
  when (new.rating is not null or old.rating is not null) execute function app.lift_rating();
drop trigger say_reasons on app.dramas;
drop trigger say_rating on app.dramas;
drop function app.say_rating();
drop function app.whole_rating(app.dramas);
alter table app.episodes drop column ai_asked_at;
alter table app.dramas drop column own_rating, drop column own_descriptors, drop column ai_said_at;
