do $$ declare p record; begin
  for p in select tablename, policyname from pg_policies where schemaname = 'app' and policyname = tablename || '_erase' loop
    execute format('drop policy %I on app.%I', p.policyname, p.tablename);
  end loop;
end $$;
drop trigger note_outside on app.restrictions;
drop trigger note_outside on app.restriction_lifts;
drop trigger note_outside on app.legal_orders;
drop trigger note_outside on app.consents;
drop policy session_epochs_leave on app.session_epochs;
drop function app.export_end(timestamptz), app.export_save(uuid, bytea, timestamptz), app.export_rows(uuid, text), app.export_text(text, uuid), app.export_take(uuid), app.export_ask();
drop function app.monthly_report(date), app.tidy_safety(timestamptz), app.replay_line(text, jsonb), app.replay_deletion(jsonb), app.urgent_new(uuid, jsonb), app.outside_sent(uuid[]);
drop function app.data_gaps(), app.erase_finish(timestamptz), app.erase_text(text, uuid), app.erase_run(uuid[]), app.erase_open(timestamptz, uuid[]), app.erase_begin(timestamptz), app.law_waits(uuid);
drop function app.undo_deletion(), app.delete_account(text), app.deletion_state(), app.leaving(uuid);
drop function app.check_log(), app.link_log(), app.link_print(bytea, uuid[], bytea[]), app.line_print(app.staff_log);
drop table app.log_links, app.outside_lines, app.exports, app.erase_tasks, app.deletions, app.data_map;
drop function app.note_outside();
