-- VD-719 · Erasing and the data file reach every table of the list in 0039, whenever it was made. 0039 could open only the tables
-- that had their line then, and forced row security hides the others without an error: their rows simply stayed.
do $$ declare t text; begin
  foreach t in array array['choices', 'continue_removed', 'hides', 'search_settings', 'searches'] loop
    execute format('create policy %I on app.%I for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()))', t || '_erase', t);
  end loop;
end $$;
-- The marks of a search carry a signed name. Each day's leave after nine days, and an erase begins after fourteen.
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, why) values ('search_marks', 'person = app.search_sign($1::text)', 'a signed name, gone with its day after nine days');
alter table app.data_map force row level security;

-- Tables that know a person and have no line, lines the database cannot carry out any more, and tables an erase would not see.
create or replace function app.data_gaps() returns table (relation text, problem text) language plpgsql set search_path = '' as $$
declare m app.data_map; v_sql text;
begin
  return query select c.relname::text, 'no line in app.data_map' from pg_catalog.pg_class c where c.relnamespace = 'app'::regnamespace and c.relkind in ('r', 'p') and not c.relispartition
    and not exists (select from app.data_map x where x.relation = c.relname) and (
      exists (select from pg_catalog.pg_attribute a where a.attrelid = c.oid and a.attname in ('account_id', 'owner_id', 'viewer_id', 'reporter_id', 'actor_id'))
      or exists (select from pg_catalog.pg_constraint k where k.conrelid = c.oid and k.contype = 'f' and k.confrelid = 'app.accounts'::regclass)) order by 1;
  return query select x.relation, 'no policy ' || x.relation || '_erase' from app.data_map x where (x.days is not null or x.label is not null) and to_regclass('app.' || x.relation) is not null
    and not exists (select from pg_catalog.pg_policy p where p.polrelid = to_regclass('app.' || x.relation) and p.polname = x.relation || '_erase') order by 1;
  for m in select * from app.data_map x where to_regclass('app.' || x.relation) is not null order by x.relation loop
    begin
      foreach v_sql in array array[app.erase_text(m.relation, '00000000-0000-0000-0000-000000000000'), app.export_text(m.relation, '00000000-0000-0000-0000-000000000000')] loop
        if v_sql is not null then execute 'explain ' || v_sql; end if;
      end loop;
    exception when others then relation := m.relation; problem := sqlerrm; return next;
    end;
  end loop;
end $$;
