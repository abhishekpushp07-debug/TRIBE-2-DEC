revoke usage, select on sequence platform.jobs_id_seq from app_worker;
revoke select, insert, update, delete on platform.jobs, platform.worker_heartbeats from app_worker;
revoke usage on schema platform from app_worker;
drop function app.make_append_only(regclass);
drop function app.session_epoch();
drop function app.actor_id();
drop schema app;
