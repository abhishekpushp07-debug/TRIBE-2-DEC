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
