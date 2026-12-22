-- TEST-ONLY. Whose picture, story and music it is stands declared for every drama a test makes, so that a test of releases
-- need not say it. The tests of the declaration itself (0037) take the row away first.
create policy drama_rights_tests on app.drama_rights for all to owner_migrator using (pg_trigger_depth() > 0) with check (pg_trigger_depth() > 0);
create function app.declare_rights() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app.drama_rights (drama_id, owner_id, picture, story, music) values (new.id, new.owner_id, 'own', 'own', 'none')
    on conflict (drama_id) do nothing; -- the test said it itself
  return null;
end $$;
revoke all on function app.declare_rights() from public;
create trigger declare_rights after insert on app.dramas for each row execute function app.declare_rights();
