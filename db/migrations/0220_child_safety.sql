-- VD-715 · Child safety. Every try to open such a case is a row, its words leave in no file, a minor and something sexual in one
-- thing open the lane, a confirmed case freezes the whole account, and the report to the authorities is a fact with a number.

-- A raised error would take the row of the refused try back with it, so the answer to that try is nothing.
alter function app.case_file(uuid) rename to case_read;
create function app.case_file(p_case uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  return app.case_read(p_case);
exception when sqlstate 'TS001' then
  perform app.staff_refused(p_case, 'getCase_NOT_FOUND');
  return null;
end $$;

-- What such a case is about: its words stand in nobody's data file, the reporter's or the uploader's, until a person clears it.
create function app.is_sealed(p_kind text, p_id uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.cases c where c.target_kind = p_kind and c.target_id = p_id and c.sealed and c.decision is distinct from 'no_breach'
    and not exists (select from app.appeals a where a.case_id = c.id and a.outcome = 'overturned')) $$;
-- Nobody is told that a case is about a child, or that somebody takes him for one.
create function app.quiet(p_rule text) returns text language sql immutable parallel safe set search_path = '' as $$
  select case when p_rule in ('child_safety', 'underage') then 'safety_review' else p_rule end $$;
alter table app.data_map no force row level security;
do $$ declare x record; begin
  for x in select * from (values ('reports', 'text', 'target_kind, target_id'), ('dramas', 'title', '''drama'', id'), ('dramas', 'synopsis', '''drama'', id'),
      ('episodes', 'title', '''episode'', id'), ('comments', 'body', '''comment'', id'), ('channels', 'name', '''channel'', id'), ('channels', 'bio', '''channel'', id')) as t (relation, word, thing) loop
    update app.data_map set takes = regexp_replace(takes, '\m' || x.word || '\M', format('case when not app.is_sealed(%s) then %s end as %s', x.thing, x.word, x.word)) where relation = x.relation;
  end loop;
  update app.data_map set takes = regexp_replace(takes, '\mrule\M', 'app.quiet(rule) as rule') where relation in ('restrictions', 'strikes');
end $$;
insert into app.data_map (relation, mine, days, why) values
  ('word_looks', 'drama_id in (select d.id from app.dramas d where d.owner_id = $1)', 0, 'titles that wait a few seconds to be read');
alter table app.data_map force row level security;
create function app.quiet_notice() returns trigger language plpgsql set search_path = '' as $$
begin new.rule := app.quiet(new.rule); return new; end $$;
create trigger quiet_notice before insert on app.notices for each row execute function app.quiet_notice();

-- A minor and something sexual in one thing, in its words, its pictures or both: hidden, and first in the list.
create function app.child_lane(p_kind text, p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if app.restricted(p_kind, p_id) and exists (select from app.cases c where c.target_kind = p_kind and c.target_id = p_id and c.sealed and c.state in ('open', 'acknowledged')) then return; end if;
  perform app.restrict(p_kind, p_id, 'hold', 'match', 'child_safety', null);
end $$;
-- Dramas whose words changed. The worker reads them within ten seconds and takes the row away.
create table app.word_looks (drama_id uuid primary key references app.dramas (id) on delete cascade);
create function app.words_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if app.by_program() then
    insert into app.word_looks (drama_id) values (case tg_table_name when 'dramas' then new.id else (to_jsonb(new) ->> 'drama_id')::uuid end) on conflict do nothing;
  end if;
  return null;
end $$;
create trigger words_new after insert on app.dramas for each row execute function app.words_changed();
create trigger words_changed after update of title, synopsis on app.dramas for each row when ((old.title, old.synopsis) is distinct from (new.title, new.synopsis)) execute function app.words_changed();
create trigger words_new after insert on app.episodes for each row when (new.title is not null) execute function app.words_changed();
create trigger words_changed after update of title on app.episodes for each row when (old.title is distinct from new.title) execute function app.words_changed();
-- The filter of comments and posts (0032, 0034) finds both words itself and hides the text; from here on a person looks at it.
create function app.child_words() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_case uuid;
begin
  if tg_table_name = 'comments' then perform app.child_lane('comment', new.id); return null; end if;
  -- A post has no case of its own: the person reads it in the case of its channel, which stays as it is.
  v_case := app.join_case('channel', new.channel_id, app.clock('child_safety'));
  update app.cases set seen = concat_ws(E'\n', seen, new.body) where id = v_case;
  return null;
end $$;
create trigger child_words after insert or update of body on app.comments for each row when (new.state = 'held' and new.reason = 'CHILD') execute function app.child_words();
create trigger child_words after insert or update of body on app.posts for each row when (new.state = 'held' and new.reason = 'CHILD') execute function app.child_words();

-- Confirmed: the whole account stands still. Its other things wait for a look too, and nothing that is proof can leave.
create function app.child_confirmed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.restrict('account', new.target_id, 'hold', 'staff', new.rule, new.case_id);
  insert into app.legal_holds (target_kind, target_id, reason, review_on, set_by) values ('account', new.target_id, 'case ' || new.case_id, current_date + 180, new.by_id);
  return null;
end $$;
create trigger child_confirmed after insert on app.restrictions for each row
  when (new.effect = 'freeze' and new.source = 'staff' and new.rule = 'child_safety') execute function app.child_confirmed();
-- Lifted: what came with the freeze ends with it, and a comment that was only suspected shows again.
create function app.child_lifted() returns trigger language plpgsql security definer set search_path = '' as $$
declare r app.restrictions;
begin
  select * into r from app.restrictions x where x.id = new.restriction_id and x.rule = 'child_safety';
  if r.effect = 'freeze' and r.source = 'staff' then
    perform app.lift(x.id, new.why) from app.restrictions x where x.case_id = r.case_id and x.target_kind = 'account' and x.effect = 'hold';
    update app.legal_holds set ended_at = now() where reason = 'case ' || r.case_id and ended_at is null;
  elsif r.target_kind = 'comment' and not app.restricted('comment', r.target_id) then
    update app.comments set state = 'shown', reason = null where id = r.target_id and state = 'held' and reason = 'CHILD';
  end if;
  return null;
end $$;
create trigger child_lifted after insert on app.restriction_lifts for each row execute function app.child_lifted();
create function app.guard_lift() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.by_id is not null and not app.has_role('child_safety')
    and exists (select from app.restrictions r join app.cases c on c.id = r.case_id where r.id = new.restriction_id and c.sealed) then
    raise exception 'no such restriction' using errcode = 'TS001'; end if;
  return new;
end $$;
create trigger guard_lift before insert on app.restriction_lifts for each row execute function app.guard_lift();

create function app.proof_kept(p_account uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select from app.restrictions r where r.target_kind = 'account' and r.target_id = p_account and r.effect = 'freeze' and r.rule = 'child_safety'
    and not exists (select from app.restriction_lifts l where l.restriction_id = r.id)) $$;
-- The number, the public name and the account itself stay as they are. The number stays taken, so nobody signs up with it anew.
create function app.guard_proof() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_who uuid;
begin
  case tg_table_name
    when 'accounts' then v_who := new.id;
    when 'deletions' then v_who := new.account_id;
    when 'channels' then v_who := new.owner_id;
    else select c.owner_id into v_who from app.channels c where c.id = new.channel_id;
  end case;
  -- 42501 is the answer "this channel cannot change anything".
  if app.proof_kept(v_who) then raise exception 'a case keeps this as it is' using errcode = case when tg_table_name in ('channels', 'handles') then '42501' else 'TS004' end; end if;
  return new;
end $$;
create trigger guard_proof before insert on app.deletions for each row when (session_user = 'app_user') execute function app.guard_proof();
create trigger guard_proof before update of phone_hash on app.accounts for each row when (session_user = 'app_user' and old.phone_hash is distinct from new.phone_hash) execute function app.guard_proof();
create trigger guard_proof before update of name, bio on app.channels for each row
  when (session_user = 'app_user' and (old.name, old.bio) is distinct from (new.name, new.bio)) execute function app.guard_proof();
create trigger guard_proof before insert or update of current on app.handles for each row when (session_user = 'app_user') execute function app.guard_proof();
-- Whoever may not upload may not write to others either, for whatever reason the account is frozen.
create function app.guard_frozen() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if app.frozen(coalesce(to_jsonb(new) ->> 'account_id', to_jsonb(new) ->> 'owner_id')::uuid) then raise exception 'posting is paused' using errcode = 'TR032'; end if;
  return new;
end $$;
create trigger guard_frozen before insert or update of body on app.comments for each row when (session_user = 'app_user') execute function app.guard_frozen();
create trigger guard_frozen before insert or update of body on app.posts for each row when (session_user = 'app_user') execute function app.guard_frozen();

-- The report to the cybercrime portal or to NCMEC. It is made only with the number the authority gave; no decision makes it.
alter table app.cases
  add column outside_route  text check (outside_route in ('cybercrime', 'ncmec')),
  add column outside_number text check (outside_number ~ '^[A-Za-z0-9][A-Za-z0-9/-]{3,39}$'),
  add column outside_due    timestamptz,                                   -- a day after the decision
  add column outside_rung   date,                                          -- the last day the worker named it as late
  add constraint outside_told check (outside <> 'filed' or (outside_at is not null and outside_by is not null and outside_route is not null and outside_number is not null));
create index cases_owed_idx on app.cases (outside_due) where outside in ('to_assess', 'to_file');
grant select (outside_route, outside_number, outside_due) on app.cases to app_user;
create function app.guard_outside() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.decision = 'remove' then new.outside := 'to_file'; end if;
  if new.decision is not null or new.outside = 'to_file' then new.outside_due := coalesce(new.outside_due, now() + interval '24 hours'); end if;
  return new;
end $$;
create trigger guard_outside before update of decision, outside on app.cases for each row
  when (new.outside in ('to_assess', 'to_file')) execute function app.guard_outside();
drop function app.case_outside(uuid, integer, text);
create function app.case_outside(p_case uuid, p_version integer, p_state text, p_route text default null, p_number text default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare v app.cases := app.staff_case(p_case, p_version); v_filed boolean := p_state = 'filed';
begin
  if v.outside is null or v.outside = 'filed' or v_filed and (p_route is null or p_number is null) then raise exception 'nothing to file' using errcode = 'TS004'; end if;
  update app.cases set outside = p_state, version = version + 1, outside_at = case when v_filed then now() end, outside_by = case when v_filed then app.me() end,
    outside_route = case when v_filed then p_route end, outside_number = case when v_filed then p_number end where id = v.id;
  perform app.log_act('case.outside', v.id, null, p_state);
  return v.version + 1;
end $$;
create function app.filings_late(p_now timestamptz) returns setof uuid language sql security definer set search_path = '' as $$
  update app.cases set outside_rung = (p_now at time zone 'Asia/Kolkata')::date where outside in ('to_assess', 'to_file') and outside_due < p_now
    and outside_rung is distinct from (p_now at time zone 'Asia/Kolkata')::date returning id $$;
-- What their forms ask for and we know. phone stays sealed; the API holds the key.
create function app.case_filing(p_case uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v app.cases; v_out jsonb;
begin
  select * into v from app.cases c where c.id = p_case and c.sealed and app.has_role('child_safety');
  if v.id is null then perform app.staff_refused(p_case, 'getFiling_NOT_FOUND'); return null; end if;
  select jsonb_build_object('kind', v.target_kind, 'targetId', v.target_id, 'reportedAt', (select min(r.created_at) from app.reports r where r.case_id = v.id), 'openedAt', v.opened_at,
      'dramaId', case v.target_kind when 'drama' then v.target_id when 'episode' then (select e.drama_id from app.episodes e where e.id = v.target_id) end,
      'person', jsonb_build_object('id', a.id, 'phone', a.phone_sealed, 'joinedAt', a.created_at, 'name', c.name, 'bio', c.bio, 'handle', h.handle),
      'files', coalesce((select jsonb_agg(jsonb_build_object('sha256', m.sha256, 'uploadedAt', m.created_at, 'shown', case when m.package is null then 'no' else 'yes' end) order by m.created_at)
        from app.case_files(v.id) f join app.media_assets m on m.id = f.id where m.sha256 is not null), '[]')) into v_out
    from app.accounts a left join app.channels c on c.owner_id = a.id left join app.handles h on h.channel_id = c.id and h.current
   where a.id = app.owner_of(v.target_kind, v.target_id);
  perform app.log_act('case.filing', v.id, null, v.category);
  return v_out;
end $$;

alter table app.word_looks enable row level security; alter table app.word_looks force row level security;
create policy word_looks_erase on app.word_looks for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
create policy word_looks_worker on app.word_looks for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, delete on app.word_looks to app_worker;
revoke all on function app.case_read(uuid) from app_user;
do $$ declare f text; begin
  foreach f in array array['app.is_sealed(text, uuid)', 'app.quiet_notice()', 'app.words_changed()', 'app.child_words()', 'app.child_confirmed()', 'app.child_lifted()', 'app.guard_lift()',
      'app.guard_proof()', 'app.guard_frozen()', 'app.guard_outside()', 'app.child_lane(text, uuid)', 'app.filings_late(timestamptz)', 'app.quiet(text)', 'app.proof_kept(uuid)',
      'app.case_file(uuid)', 'app.case_filing(uuid)', 'app.case_outside(uuid, integer, text, text, text)'] loop
    execute format('revoke all on function %s from public', f);
  end loop;
end $$;
grant execute on function app.child_lane(text, uuid), app.filings_late(timestamptz), app.proof_kept(uuid) to app_worker;
grant execute on function app.quiet(text), app.proof_kept(uuid), app.case_file(uuid), app.case_filing(uuid), app.case_outside(uuid, integer, text, text, text) to app_user;
