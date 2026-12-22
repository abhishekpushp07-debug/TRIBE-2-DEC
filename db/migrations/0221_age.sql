-- VD-716 · Age. The birth date was never written (0026); what is kept instead, its owner can read in the data file.
alter table app.data_map no force row level security;
update app.data_map set takes = takes || ', age_declared_at is not null as over_18, age_declared_at, terms_version' where relation = 'accounts';
alter table app.data_map force row level security;

-- A person found that an account holder is under 18. The account then goes the way of a deletion (0039): signed out, 14 days, erased.
create function app.minor_confirmed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not app.leaving(new.owner_id) then
    insert into app.deletions (account_id, receipt, restriction_id)
      values (new.owner_id, 'R' || upper(left(md5(gen_random_uuid()::text), 16)), app.restrict('account', new.owner_id, 'hold', 'deletion', 'account_deleted', null));
  end if;
  update app.media_assets set state = 'expired', updated_at = now() where owner_id = new.owner_id and state = 'uploading';
  update app.sessions set revoked_at = now() where account_id = new.owner_id and revoked_at is null;
  return null;
end $$;
create trigger minor_confirmed after insert on app.restrictions for each row
  when (new.effect = 'removal' and new.source = 'staff' and new.rule = 'underage') execute function app.minor_confirmed();
create function app.minor_found(p_account uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.restrictions r where r.owner_id = p_account and r.effect = 'removal' and r.rule = 'underage'
    and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) $$;
-- The holder cannot take it back; a won appeal does, unless he had asked to leave himself.
create function app.guard_undo() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if app.minor_found(new.account_id) then raise exception 'a person decided this' using errcode = 'TS004'; end if;
  return new;
end $$;
create trigger guard_undo before update of state on app.deletions for each row when (new.state = 'undone') execute function app.guard_undo();
create function app.minor_cleared() returns trigger language plpgsql security definer set search_path = '' as $$
declare r app.restrictions; v_id uuid;
begin
  select * into r from app.restrictions x where x.id = new.restriction_id and x.effect = 'removal' and x.rule = 'underage';
  if r.id is null or app.minor_found(r.owner_id) then return null; end if;
  -- asked_at is the moment of the decision itself: nobody else's request has it.
  update app.deletions set state = 'undone' where account_id = r.owner_id and state = 'waiting' and asked_at = r.created_at returning restriction_id into v_id;
  if v_id is not null then perform app.lift(v_id, 'UNDONE'); end if;
  return null;
end $$;
create trigger minor_cleared after insert on app.restriction_lifts for each row execute function app.minor_cleared();

-- Nothing is public without one of the four ratings (0017). Should one ever be, by hand or by a fault, it is held and a person looks.
create index dramas_unrated_idx on app.dramas (id) where state = 'published' and not held and coalesce(rating, '') not in ('U', 'UA7', 'UA13', 'UA16');
create function app.hold_unrated() returns setof uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  for v_id in select d.id from app.dramas d where d.state = 'published' and not d.held and coalesce(d.rating, '') not in ('U', 'UA7', 'UA13', 'UA16') loop
    perform app.restrict('drama', v_id, 'hold', 'match', 'age_rating', null);
    return next v_id;
  end loop;
end $$;
revoke all on function app.minor_confirmed(), app.minor_found(uuid), app.guard_undo(), app.minor_cleared(), app.hold_unrated() from public;
grant execute on function app.hold_unrated() to app_worker;
