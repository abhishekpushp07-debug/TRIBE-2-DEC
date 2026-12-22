-- VD-602, VD-603 (plan 08) · An episode's own language, and what the Studio remembers for a person: how things were before the
-- last bulk edit, and the last form of a set.

-- VD-603.02. Null is the drama's language. The revision, the edge's page and the search hear of it like of every other detail.
alter table app.episodes add column language text
  check (language in ('hi', 'en', 'bn', 'te', 'mr', 'ta', 'ur', 'gu', 'kn', 'or', 'ml', 'pa', 'as', 'bho'));
grant update (language) on app.episodes to app_user;
create trigger raise_revision_language before update of language on app.episodes for each row execute function app.raise_revision();
create trigger page_episode_language after update of language on app.episodes for each row
  when (old.language is distinct from new.language and new.state = 'published' and not new.held) execute function app.page_episode();

-- A drama is found under the language of each public episode as well as under its own, whoever writes its search row.
create function app.search_spoken() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.words := new.words || array_to_tsvector(array(select '#' || e.language from app.episodes e
    where e.drama_id = new.drama_id and e.state = 'published' and not e.held and e.language is not null));
  return new;
end $$;
create trigger search_spoken before insert or update of words on app.search_dramas for each row execute function app.search_spoken();
create function app.search_language() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.search_write(array(select distinct n.drama_id from new_rows n join old_rows o on o.id = n.id
    where o.language is distinct from n.language and n.state = 'published'));
  return null;
end $$;
create trigger search_language after update on app.episodes referencing old table as old_rows new table as new_rows
  for each statement execute function app.search_language();

-- VD-602.07, VD-603.05, VD-603.10. One row for a person and a kind, so nothing grows. body: the rows as they were, each with the
-- revision the edit gave it; or the form. stayed: after an undo, the rows somebody had changed since.
create table app.studio_memory (
  account_id uuid not null references app.accounts (id) on delete cascade,
  kind       text not null check (kind in ('episodes', 'dramas', 'comments', 'form')),
  id         uuid not null unique default uuidv7(),
  body       jsonb not null,
  stayed     jsonb,
  at         timestamptz not null default now(),
  primary key (account_id, kind)
);
alter table app.studio_memory enable row level security;
alter table app.studio_memory force row level security;
create policy studio_memory_own    on app.studio_memory for all to app_user using (account_id = (select app.me())) with check (account_id = (select app.me()));
create policy studio_memory_worker on app.studio_memory for select to app_worker using ((select app.worker_id()) is not null);
create policy studio_memory_erase  on app.studio_memory for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
grant select, insert, update on app.studio_memory to app_user;
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, why)
  values ('studio_memory', 'account_id = $1', 0, 'how episodes and dramas were before the last bulk edit, and the last form of a set');
alter table app.data_map force row level security;

revoke all on function app.search_spoken(), app.search_language() from public;
