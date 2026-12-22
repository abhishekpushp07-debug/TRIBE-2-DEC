drop function app.ticket_file_see(uuid, uuid), app.ticket_file_sent(uuid, uuid), app.ticket_file_start(uuid, text, integer, text);
alter table app.erase_tasks no force row level security;
delete from app.erase_tasks where relation = 'ticket_files';
alter table app.erase_tasks force row level security;
alter table app.data_map no force row level security;
delete from app.data_map where relation = 'ticket_files';
alter table app.data_map force row level security;
drop table app.ticket_files;
