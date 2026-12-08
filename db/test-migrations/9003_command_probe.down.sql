drop policy notes_worker_jobs on _spine_probe.notes;
revoke select, update (body_chars) on _spine_probe.notes from app_worker;
alter table _spine_probe.notes drop column body_chars;
drop table _spine_probe.effects;
revoke usage on schema _spine_probe from app_worker;
