-- VD-601, VD-621 · What the Studio's first page and the seller's list read.

-- VD-621.04. The wording of the question whose picture, story and music it is, as a number. A migration that raises it makes
-- every drama ask again before its next release; what is out stays out.
create function app.rights_edition() returns smallint language sql immutable parallel safe set search_path = '' as $$ select 1::smallint $$;
-- Whether that question is answered well enough to release: the one rule for the guard, the Studio and the seller's list.
create function app.rights_given(p_drama uuid) returns boolean language sql stable parallel safe set search_path = '' as $$
  select exists (select from app.drama_rights r where r.drama_id = p_drama and r.edition = app.rights_edition()
    and 'unsure' not in (r.picture, r.story, r.music) and (r.proof is not null or 'licensed' not in (r.picture, r.story, r.music))
    and (r.person_consent or not r.real_person)) $$;
revoke all on function app.rights_edition(), app.rights_given(uuid) from public;
grant execute on function app.rights_edition(), app.rights_given(uuid) to app_user, app_worker;

-- VD-601.06. How many people began to follow the channel or one of its dramas on a day in India: a number, never who. The marks
-- themselves are closed to creators.
create index marks_followed_idx on app.marks (target_id, created_at) where kind = 'follow';
create function app.new_followers(p_channel uuid, p_day date) returns integer language sql stable security definer set search_path = '' as $$
  select count(distinct m.account_id)::int from app.marks m
  where m.kind = 'follow' and app.may_studio(p_channel, 'numbers')
    and m.target_id in (select p_channel union all select d.id from app.dramas d where d.channel_id = p_channel)
    and m.created_at >= p_day::timestamp at time zone 'Asia/Kolkata' and m.created_at < (p_day + 1)::timestamp at time zone 'Asia/Kolkata' $$;
-- VD-601.07. Comments that wait for an answer: visible first comments of viewers without a visible reply of the team, which is the
-- owner until VD-623 names one. A channel may have a million comments, so only its newest ten thousand are looked through.
create function app.unanswered(p_channel uuid) returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::int from (
      select c.* from app.channels o join app.comments c on c.owner_id = o.owner_id and c.state = 'shown'
      where o.id = p_channel and app.may_studio(p_channel, 'comments') order by c.created_at desc limit 10000) c
  where c.parent_id is null and c.account_id <> c.owner_id
    and not exists (select from app.blocks b where b.owner_id = c.owner_id and b.account_id = c.account_id)
    and not exists (select from app.comments a where a.parent_id = c.id and a.state = 'shown' and a.account_id = c.owner_id) $$;
revoke all on function app.new_followers(uuid, date), app.unanswered(uuid) from public;
grant execute on function app.new_followers(uuid, date), app.unanswered(uuid) to app_user;

-- VD-601.13. Every title as the search writes it (0043), so that a Hindi title is found when it is typed in Roman letters. The
-- migration that raises app.search_rule() fills the two columns again.
alter table app.dramas add column title_key text not null default ''; alter table app.episodes add column title_key text not null default '';
create function app.title_key() returns trigger language plpgsql set search_path = '' as $$
begin
  new.title_key := case when new.title = '' then '' else app.search_key(new.title) end;
  return new;
end $$;
create trigger title_key before insert or update of title on app.dramas for each row execute function app.title_key();
create trigger title_key before insert or update of title on app.episodes for each row execute function app.title_key();
alter table app.dramas no force row level security; alter table app.episodes no force row level security;
update app.dramas set title_key = app.search_key(title); update app.episodes set title_key = app.search_key(title) where title <> '';
alter table app.dramas force row level security; alter table app.episodes force row level security;
grant select (title_key) on app.dramas, app.episodes to app_user;
