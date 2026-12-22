alter table app.data_map no force row level security;
delete from app.data_map where relation = 'studio_memory';
alter table app.data_map force row level security;
drop table app.studio_memory;
drop trigger search_language on app.episodes; drop trigger search_spoken on app.search_dramas;
drop function app.search_language(), app.search_spoken();
drop trigger page_episode_language on app.episodes; drop trigger raise_revision_language on app.episodes;
alter table app.episodes drop column language;
