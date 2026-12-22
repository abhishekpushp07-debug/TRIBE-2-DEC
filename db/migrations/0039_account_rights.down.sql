do $$ declare p record; begin
  for p in select tablename, policyname from pg_policies where schemaname = 'app' and policyname = tablename || '_erase' loop
    execute format('drop policy %I on app.%I', p.policyname, p.tablename);
  end loop;
end $$;
drop policy session_epochs_leave on app.session_epochs;
drop function app.export_end(timestamptz), app.export_save(uuid, bytea, timestamptz), app.export_rows(uuid, text), app.export_text(text, uuid), app.export_take(uuid), app.export_ask();
drop function app.data_gaps(), app.erase_finish(timestamptz), app.erase_text(text, uuid), app.erase_run(uuid), app.erase_open(timestamptz), app.erase_begin(timestamptz);
drop function app.undo_deletion(), app.delete_account(text), app.deletion_state(), app.leaving(uuid);
drop table app.exports, app.erase_tasks, app.deletions, app.data_map;
