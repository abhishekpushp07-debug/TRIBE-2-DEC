-- VD-117 · The records of access: a grant that has not begun covers nothing, an account that closes leaves its numbered records
-- behind without the person, and support reads one page about the one person behind a case.

-- As in 0024, but the other grant that still reaches as far as a pass must have begun.
create or replace function app.grant_ended() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(24, app.pass_lock(new.account_id));
  update app.passes p set over = true where p.viewer_id = new.account_id and p.drama_id = new.drama_id and not p.over
    and p.ends_at > greatest(now() + interval '2 hours', least(new.valid_until, new.revoked_at) + interval '15 minutes')
    and not exists (select from app.grants g where g.account_id = new.account_id and g.drama_id = new.drama_id and g.revoked_at is null and g.valid_from <= now()
      and (g.episode_id is null or g.episode_id = new.episode_id) and coalesce(g.valid_until, 'infinity') >= p.ends_at - interval '15 minutes');
  if found then perform app.pass_lines(new.account_id); end if;
  return null;
end $$;

-- 0039 deleted both with the account. What was given, until when and why is a record with a number: the person leaves it, it stays.
alter table app.data_map no force row level security;
update app.data_map set sets = 'account_id = null', why = 'the numbered record of an access stays, without the person' where relation = 'grants';
update app.data_map set days = null, why = 'the lines of those records: dates and reasons, no person' where relation = 'grant_events';
alter table app.data_map force row level security;
-- As in 0039, and how many of those records stay: read before the last yes.
create or replace function app.deletion_state() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('state', coalesce(d.state, 'none'), 'receipt', d.receipt, 'askedAt', d.asked_at, 'eraseAt', d.erase_at, 'dueAt', d.due_at,
      'dramas', (select count(*) from app.dramas x where x.owner_id = me.id),
      'planned', (select count(*) from app.episodes x where x.owner_id = me.id and x.state = 'scheduled'),
      'uploads', (select count(*) from app.media_assets x where x.owner_id = me.id and x.state = 'uploading'),
      'holders', (select count(distinct g.account_id) from app.grants g join app.dramas x on x.id = g.drama_id
        where x.owner_id = me.id and g.account_id <> me.id and g.revoked_at is null and (g.valid_until is null or g.valid_until > now())),
      'accessRecords', (select count(*) from app.grants g where g.account_id = me.id))
    from (select app.me() as id) me left join app.deletions d on d.account_id = me.id and d.state <> 'undone' where me.id is not null $$;

-- Who may read the case reads this: every grant of its person with its dated lines, and what was watched of that drama. Never the
-- number, never anybody else, and never one's own. A case about a thing has no one person behind it.
create function app.case_access(p_case uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c app.cases; v_who uuid; v jsonb;
begin
  select * into c from app.cases x where x.id = p_case and case when x.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end;
  v_who := case c.target_kind when 'account' then c.target_id when 'service' then (select r.reporter_id from app.reports r where r.case_id = c.id limit 1) end;
  if v_who is null then raise exception 'no person behind this case' using errcode = 'TS001'; end if;
  if v_who = app.me() then raise exception 'nobody looks after their own' using errcode = 'TS003'; end if;
  select jsonb_build_object('since', a.created_at, 'status', a.status, 'grants', coalesce((select jsonb_agg(jsonb_build_object(
      'id', g.id, 'dramaId', d.id, 'title', d.title, 'episode', e.number, 'source', g.source, 'from', g.valid_from, 'until', g.valid_until, 'takenBackAt', g.revoked_at,
      'state', case when g.revoked_at is not null then 'taken_back' when g.valid_until <= now() then 'ended' when g.valid_from > now() then 'later' else 'open' end,
      'lines', (select jsonb_agg(jsonb_build_object('at', l.created_at, 'move', l.move, 'until', l.valid_until, 'why', l.why) order by l.id)
        from app.grant_events l where l.grant_id = g.id),
      'watched', coalesce((select jsonb_agg(jsonb_build_object('number', x.number, 'finished', w.finished, 'at', to_timestamp(w.seq / 1000.0)) order by x.number)
        from app.watch_state w join app.episodes x on x.id = w.episode_id where w.viewer_id = v_who and x.drama_id = d.id), '[]')) order by g.id desc)
      from (select * from app.grants y where y.account_id = v_who order by y.id desc limit 100) g
      join app.dramas d on d.id = g.drama_id left join app.episodes e on e.id = g.episode_id), '[]')) into v from app.accounts a where a.id = v_who;
  perform app.log_act('access.read', p_case, v_who, c.category);
  return v;
end $$;
revoke all on function app.case_access(uuid) from public;
grant execute on function app.case_access(uuid) to app_user;
