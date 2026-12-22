drop function app.case_filing(uuid), app.filings_late(timestamptz), app.case_outside(uuid, integer, text, text, text);
create function app.case_outside(p_case uuid, p_version integer, p_state text) returns integer language plpgsql security definer set search_path = '' as $$
declare v app.cases := app.staff_case(p_case, p_version);
begin
  if v.outside is null or v.outside = 'filed' then raise exception 'nothing to file' using errcode = 'TS004'; end if;
  update app.cases set outside = p_state, version = version + 1, outside_at = case when p_state = 'filed' then now() end,
    outside_by = case when p_state = 'filed' then app.me() end where id = v.id;
  perform app.log_act('case.outside', v.id, null, p_state);
  return v.version + 1;
end $$;
revoke all on function app.case_outside(uuid, integer, text) from public;
grant execute on function app.case_outside(uuid, integer, text) to app_user;
drop trigger guard_outside on app.cases;
drop index app.cases_owed_idx;
alter table app.cases drop constraint outside_told, drop column outside_route, drop column outside_number, drop column outside_due, drop column outside_rung;
drop trigger guard_frozen on app.posts;
drop trigger guard_frozen on app.comments;
drop trigger guard_proof on app.handles;
drop trigger guard_proof on app.channels;
drop trigger guard_proof on app.accounts;
drop trigger guard_proof on app.deletions;
drop trigger guard_lift on app.restriction_lifts;
drop trigger child_lifted on app.restriction_lifts;
drop trigger child_confirmed on app.restrictions;
drop trigger child_words on app.posts;
drop trigger child_words on app.comments;
drop trigger words_changed on app.episodes;
drop trigger words_new on app.episodes;
drop trigger words_changed on app.dramas;
drop trigger words_new on app.dramas;
drop trigger quiet_notice on app.notices;
drop table app.word_looks;
drop function app.guard_outside(), app.guard_frozen(), app.guard_proof(), app.proof_kept(uuid), app.guard_lift(), app.child_lifted(), app.child_confirmed(), app.child_words(),
  app.word_look_due(), app.child_lane(text, uuid), app.quiet_notice();
alter table app.data_map no force row level security;
delete from app.data_map where relation = 'word_looks';
update app.data_map set takes = regexp_replace(regexp_replace(takes, 'case when not app\.is_sealed\([^)]*\) then (\w+) end as \w+', '\1', 'g'), 'app\.quiet\(rule\) as rule', 'rule')
  where relation in ('reports', 'dramas', 'episodes', 'comments', 'channels', 'restrictions', 'strikes');
alter table app.data_map force row level security;
drop function app.is_sealed(text, uuid), app.quiet(text), app.case_file(uuid);
alter function app.case_read(uuid) rename to case_file;
grant execute on function app.case_file(uuid) to app_user;
