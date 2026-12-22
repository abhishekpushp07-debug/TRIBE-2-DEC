-- VD-304.04 · What the supplier's own block list holds, as far as its answers told us. The worker compares it with app.edge_blocks and
-- sends only the difference, 50 names a call, so a line leaves the edge when it leaves our table or ends. A name is "<kind>:<name>".
create table app.edge_held (name text primary key check (length(name) between 6 and 512));
alter table app.edge_held enable row level security;
alter table app.edge_held force row level security;
create policy held_worker on app.edge_held for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, insert, delete on app.edge_held to app_worker;

alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, why) values ('edge_held', 'false', 'no person: numbers of passes and packages, each gone when it ends');
alter table app.data_map force row level security;
