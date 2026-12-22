create or replace function app.me() returns uuid language sql stable set search_path = '' as $$ select actor_id from app.session_epochs $$;
drop function app.take_out_word(text, text);
drop policy out_staff on app.words_out;
alter table app.words_out add column by_ref text not null default 'staff', drop column id;
alter table app.words_out alter column by_ref drop default;
create policy out_worker on app.words_out for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, insert, update on app.words_out to app_worker;
