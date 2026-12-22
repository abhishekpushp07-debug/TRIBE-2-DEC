drop policy counts_mark on app.target_counts;
drop trigger mark_live on app.staff_log;
drop trigger mark_live on app.audit_log;
drop trigger mark_live on app.case_alerts;
drop trigger mark_live on app.episodes;
drop function app.live_split(text), app.live_picture(text), app.sees_live(), app.open_live(), app.live_report(uuid, integer, integer, integer), app.mark_live();
drop index app.watch_joins_recent_idx;
drop table app.live_marks, app.spend_days, app.live_days, app.live_splits, app.live_calls, app.live_figures;
