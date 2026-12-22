drop trigger guard_media on app.episodes;
drop function app.guard_media();
alter table app.dramas drop column cover_id, drop column trailer_id;
alter table app.episodes drop column media_id;
drop table app.safety_verdicts, app.media_jobs, app.media_assets;
drop function app.place_job();
