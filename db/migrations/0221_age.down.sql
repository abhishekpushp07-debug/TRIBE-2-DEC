drop function app.hold_unrated();
drop index app.dramas_unrated_idx;
drop trigger minor_cleared on app.restriction_lifts;
drop trigger guard_undo on app.deletions;
drop trigger minor_confirmed on app.restrictions;
drop function app.minor_cleared(), app.guard_undo(), app.minor_found(uuid), app.minor_confirmed();
alter table app.data_map no force row level security;
update app.data_map set takes = replace(takes, ', age_declared_at is not null as over_18, age_declared_at, terms_version', '') where relation = 'accounts';
alter table app.data_map force row level security;
