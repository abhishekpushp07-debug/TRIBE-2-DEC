drop trigger guard_label on app.dramas;
drop trigger guard_rights on app.dramas;
drop trigger guard_rights on app.episodes;
drop function app.staff_rate(uuid, text, text[]), app.staff_label(uuid, boolean, text), app.guard_label(), app.guard_rights(), app.order_enter(jsonb), app.return_claims(timestamptz);
drop function app.can_counter(uuid), app.claim_counter(uuid, text, bytea), app.claim_withdraw(text), app.end_claim(app.claim_targets, text, text), app.settle_claims(app.cases, boolean), app.claim_state(text);
drop function app.file_claim(jsonb, bytea, bytea, jsonb);
alter table app.dramas drop column ai_locked, drop column rating_floor;
drop table app.drama_rights, app.legal_orders, app.claim_targets, app.claims;
