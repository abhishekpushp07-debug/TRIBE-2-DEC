-- VD-109.05 · A deleted draft takes its files along (the worker, drama.deleted), so what must stay is not deletable. 0036 keeps a
-- held drama; this keeps a draft with a held episode in it, and what a legal hold names: the draft, an episode, its channel, its owner.
create function app.keep_evidence() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if session_user = 'app_user' and (app.kept_by_law(old.owner_id, old.id) or exists (select from app.episodes e
      where e.drama_id = old.id and (e.held or app.kept_by_law(e.owner_id, e.drama_id, e.id)))) then
    raise exception 'this draft is kept for now' using errcode = 'TR005';
  end if;
  return old;
end $$;
revoke all on function app.keep_evidence() from public;
create trigger keep_evidence before delete on app.dramas for each row execute function app.keep_evidence();
