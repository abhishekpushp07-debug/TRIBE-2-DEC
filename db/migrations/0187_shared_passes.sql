-- VD-319.01, .10 to .12 · One pass that plays at fifty addresses is closed. The worker counts the addresses in its memory
-- (apps/worker/src/edge/shared.ts) and calls app.close_pass() once with the number of them: no address, and no hash of one, is ever
-- written here. Twice in 7 days the viewer simply gets a new pass. From the third time a person looks first, because the account is
-- sold or somebody else holds it. Free episodes have shared addresses without a number, so nothing here can stop one.
create index passes_number_idx on app.passes (number);

alter table app.notices drop constraint notices_kind_check;
alter table app.notices add constraint notices_kind_check check (kind in ('held', 'removed', 'frozen', 'lifted', 'channel_ended', 'appeal_refused',
  'warning', 'strike', 'labelled', 'label_removed', 'rated', 'pass_closed', 'pass_waits', 'pass_back'));
alter table app.clocks no force row level security;
insert into app.clocks (category, version, from_day, decide_in, rank, open_to_all, source)
  values ('shared_pass', 1, date '2026-12-22', interval '24 hours', 4, false, 'our own rule: the third pass within 7 days that played at fifty addresses');
alter table app.clocks force row level security;

-- True: this call closed it. The pass lock (0024) comes first, as everywhere: a pass given in this moment is on the list or is not given.
create function app.close_pass(p_number text, p_addresses integer) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_viewer uuid; v_today date := (now() at time zone 'Asia/Kolkata')::date; v_before text[]; v_case uuid;
begin
  select viewer_id into v_viewer from app.passes where number = p_number and day >= v_today and ends_at > now();
  if v_viewer is null then return false; end if;                            -- it has ended, or it opens free episodes alone
  perform pg_advisory_xact_lock(24, app.pass_lock(v_viewer));
  update app.passes set over = true where number = p_number and day >= v_today and not over;
  if not found then return false; end if;
  perform app.pass_lines(v_viewer);
  if exists (select from app.pass_blocks where viewer_id = v_viewer and drama_id is null and until > now()) then return true; end if;
  -- What was closed before a person opened the account again counts no more.
  v_before := array(select detail from app.notices where owner_id = v_viewer and kind = 'pass_closed' and created_at > greatest(now() - interval '7 days',
    (select max(created_at) from app.notices where owner_id = v_viewer and kind = 'pass_back')) order by created_at);
  if cardinality(v_before) >= 2 then
    v_case := app.join_case('account', v_viewer, app.clock('shared_pass'));
    update app.cases set seen = concat_ws(E'\n', seen, 'Passes closed within 7 days, and the addresses that each played at: ' || array_to_string(v_before || p_addresses::text, ', ')) where id = v_case;
    insert into app.pass_blocks (viewer_id, case_ref, reason) values (v_viewer, v_case, 'SHARED_PASS');
  end if;
  insert into app.notices (owner_id, kind, rule, target_kind, target_id, detail)
    values (v_viewer, case when v_case is null then 'pass_closed' else 'pass_waits' end, 'shared_pass', 'account', v_viewer, p_addresses);
  return true;
end $$;

-- The case has ended: the account plays on, unless a person removed it and no appeal has brought it back.
create function app.shared_case_ended() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.decision = 'remove' and not exists (select from app.appeals where case_id = new.id and outcome = 'overturned') then return null; end if;
  update app.pass_blocks set until = now() where viewer_id = new.target_id and case_ref = new.id::text and until > now();
  if found then
    insert into app.notices (owner_id, kind, rule, target_kind, target_id) values (new.target_id, 'pass_back', 'shared_pass', 'account', new.target_id);
  end if;
  return null;
end $$;
create trigger shared_case_ended after update of state on app.cases for each row
  when (new.state = 'closed' and new.target_kind = 'account') execute function app.shared_case_ended();

create policy passes_closing on app.passes      for all to owner_migrator using (session_user = 'app_worker') with check (session_user = 'app_worker');
create policy lines_closing  on app.edge_blocks for all to owner_migrator using (session_user = 'app_worker') with check (session_user = 'app_worker');
create policy blocks_program on app.pass_blocks for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
revoke all on function app.close_pass(text, integer), app.shared_case_ended() from public;
grant execute on function app.close_pass(text, integer) to app_worker;
