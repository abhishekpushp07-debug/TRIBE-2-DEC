alter table app.data_map no force row level security;
delete from app.data_map where relation = 'edge_held';
alter table app.data_map force row level security;
drop table app.edge_held;
