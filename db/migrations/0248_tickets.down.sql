drop function app.ticket_times(), app.ticket_answer(uuid, integer, text, text), app.ticket_claim(uuid, integer), app.staff_ticket(uuid, integer), app.ticket_read(uuid), app.ticket_talk(uuid), app.ticket_desk(),
  app.ticket_say(uuid, text, text), app.ticket_open(text, uuid, text, text, text), app.ticket_full(uuid), app.ticket_turn(uuid), app.ticket_due(uuid, uuid);
alter table app.erase_tasks no force row level security;
delete from app.erase_tasks where relation in ('tickets', 'ticket_lines');
alter table app.erase_tasks force row level security;
alter table app.data_map no force row level security;
delete from app.data_map where relation in ('tickets', 'ticket_lines');
alter table app.data_map force row level security;
drop table app.ticket_lines, app.tickets;
alter table app.staff_roles no force row level security;
delete from app.staff_roles where role = 'support';
alter table app.staff_roles force row level security;
alter table app.staff_roles drop constraint staff_roles_role_check, add constraint staff_roles_role_check check (role in ('reviewer', 'senior', 'child_safety', 'admin', 'editor'));
