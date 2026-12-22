drop trigger shared_case_ended on app.cases;
drop function app.shared_case_ended(), app.close_pass(text, integer);
drop policy passes_closing on app.passes;
drop policy lines_closing on app.edge_blocks;
drop policy blocks_program on app.pass_blocks;
drop index app.passes_number_idx;
alter table app.cases no force row level security;
update app.cases set category = 'other', clock_version = 1 where category = 'shared_pass';
alter table app.cases force row level security;
alter table app.clocks no force row level security;
delete from app.clocks where category = 'shared_pass';
alter table app.clocks force row level security;
alter table app.notices no force row level security;
delete from app.notices where kind in ('pass_closed', 'pass_waits', 'pass_back');
alter table app.notices force row level security;
alter table app.notices drop constraint notices_kind_check;
alter table app.notices add constraint notices_kind_check check (kind in ('held', 'removed', 'frozen', 'lifted', 'channel_ended', 'appeal_refused',
  'warning', 'strike', 'labelled', 'label_removed', 'rated'));
