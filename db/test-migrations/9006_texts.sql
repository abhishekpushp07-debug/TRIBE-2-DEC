-- TEST-ONLY. A text that a test writes past the API has passed its check, so that a test of releases need not say it. Where the API
-- asked, its answer stays. The tests of the check itself (0162) take these triggers away first.
create function app.declare_texts() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  n jsonb := to_jsonb(new);
  v_language text := case tg_argv[0] when 'drama' then n ->> 'language' when 'episode' then (select d.language from app.dramas d where d.id = (n ->> 'drama_id')::uuid) end;
begin
  insert into app.text_checks (target_id, target_kind, field, sha256, owner_id, language, verdict, wanted, edition)
    select (n ->> 'id')::uuid, tg_argv[0], f, app.text_sum(v_language, n ->> f), (n ->> 'owner_id')::uuid, v_language, 'pass', false, app.words_edition()
    from unnest(tg_argv[1:]) f where n ->> f <> '' on conflict do nothing;
  return new;
end $$;
revoke all on function app.declare_texts() from public;
create policy text_checks_declared on app.text_checks for all to owner_migrator using (pg_trigger_depth() > 0) with check (pg_trigger_depth() > 0);
create policy word_state_declared  on app.word_state  for select to owner_migrator using (pg_trigger_depth() > 0);
create trigger declare_texts before insert or update of state, title, synopsis, language on app.dramas for each row
  when (new.state in ('scheduled', 'published')) execute function app.declare_texts('drama', 'title', 'synopsis');
create trigger declare_texts before insert or update of state, title, synopsis on app.episodes for each row
  when (new.state in ('scheduled', 'published')) execute function app.declare_texts('episode', 'title', 'synopsis');
create trigger declare_texts after insert or update of name, bio on app.channels for each row execute function app.declare_texts('channel', 'name', 'bio');
