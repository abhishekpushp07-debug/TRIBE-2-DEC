alter table app.data_map no force row level security;
delete from app.data_map where relation = 'play_places';
alter table app.data_map force row level security;
drop function app.place_signs(uuid[], uuid[], integer[]);
drop function app.take_place(uuid, uuid);
drop table app.play_places;
drop function app.place_moved();
