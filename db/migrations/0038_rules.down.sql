drop trigger guard_rules on app.media_assets;
drop trigger guard_rules on app.dramas;
drop trigger guard_rules on app.episodes;
drop function app.guard_rules(), app.need_rules(text), app.rules_open(), app.accept_rules(text, integer, text), app.rules_publish(text, text, text), app.rules_now(text), app.remind_rules(timestamptz);
drop function app.consent(text, boolean, integer, text, timestamptz), app.may_use(uuid, text);
drop table app.consents, app.broadcasts, app.rule_acceptances, app.rule_editions;
drop function app.never_changes();
