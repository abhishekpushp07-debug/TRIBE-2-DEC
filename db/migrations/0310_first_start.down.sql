alter table app.data_map no force row level security;
update app.data_map set takes = 'languages, genres, chosen_at' where relation = 'choices';
alter table app.data_map force row level security;
alter table app.choices no force row level security;
delete from app.choices where chosen_at is null;
alter table app.choices force row level security;
alter table app.choices drop column screen, drop column screen_at, alter column chosen_at set not null;
alter table app.inbox_seen drop column following_at;
