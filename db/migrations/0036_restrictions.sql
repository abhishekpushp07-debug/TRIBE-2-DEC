-- VD phase 7 · Safety, part 2: what a decision does.
-- One case, one decision, by its owner. What nobody has to wait for is closed at once; a removal stays open to an appeal.
create function app.case_decide(p_case uuid, p_version integer, p_decision text, p_strike boolean) returns integer
language plpgsql security definer set search_path = '' as $$
declare v app.cases := app.staff_case(p_case, p_version);
begin
  if v.state <> 'acknowledged' or v.owner_id is distinct from app.me() then raise exception 'claim the case first' using errcode = 'TS004'; end if;
  update app.cases set state = case when p_decision = 'remove' then 'decided' else 'closed' end, decision = p_decision, decided_at = now(),
    decided_by = app.me(), in_time = now() <= due_at, version = version + 1 where id = v.id;
  perform app.audit('case.decide', v.id::text, jsonb_build_object('decision', p_decision, 'strike', p_strike));
  return v.version + 1;
end $$;
revoke all on function app.case_decide(uuid, integer, text, boolean) from public;
grant execute on function app.case_decide(uuid, integer, text, boolean) to app_user;
