-- VD-706 · Whatever is done to a creator's thing is told to them in the same transaction: the rule, the thing, the place in the
-- video, and an entry in the inbox that rings their phones. What one act does to many things is one notice with a list.
alter table app.notices
  add column head_id    uuid references app.notices (id) on delete cascade,  -- the notice of the same act that this one is a line of
  add column episode_id uuid,                                                -- where it was seen; no foreign key: the notice outlives the episode
  add column at_second  integer check (at_second between 0 and 36000);
create index notices_head_idx on app.notices (head_id);
alter table app.data_map no force row level security;
update app.data_map set takes = 'kind, rule, target_kind, target_id, episode_id, at_second, detail, until, created_at' where relation = 'notices';
alter table app.data_map force row level security;

-- The last moment of an appeal: six months for a strike, a year for every other decision, null where nothing was decided against anybody.
create function app.appeal_until(p_kind text, p_at timestamptz) returns timestamptz language sql stable set search_path = '' as $$
  select case when p_kind in ('warning', 'strike') then ((p_at at time zone 'Asia/Kolkata') + interval '6 months') at time zone 'Asia/Kolkata'
    when p_kind in ('held', 'removed', 'frozen', 'channel_ended', 'labelled', 'rated') then p_at + interval '365 days' end $$;

-- try.seen_episode and try.seen_second: the place that staff name with their act. Without them it is the case's own episode and
-- the first moment that a report of it gives; a case about a child tells no moment.
create function app.tell_owner() returns trigger language plpgsql security definer set search_path = '' as $$
declare c app.cases; v_seen uuid := nullif(current_setting('try.seen_episode', true), '');
begin
  select x.* into c from app.cases x where x.id = (select r.case_id from app.restrictions r where r.id = new.restriction_id);
  if c.id is null then                                                     -- a strike or a label: the case this transaction has just decided
    select x.* into c from app.cases x where x.decided_at = now() and (x.target_kind, x.target_id) in
      (select new.target_kind, new.target_id union all select 'episode', e.id from app.episodes e where e.drama_id = new.target_id) limit 1;
  end if;
  new.at_second := coalesce(nullif(current_setting('try.seen_second', true), '')::integer,
    (select min(r.at_second) from app.reports r where r.case_id = c.id and not c.sealed));
  new.episode_id := (select e.id from app.episodes e where e.owner_id = new.owner_id
    and e.id = coalesce(v_seen, case when new.target_kind = 'episode' then new.target_id when c.target_kind = 'episode' then c.target_id end));
  if v_seen is not null and new.episode_id is null then raise exception 'no such episode of this creator' using errcode = 'TS001'; end if;
  if new.kind = 'channel_ended' then                                       -- the last of the strikes that ended it
    select n.episode_id, n.at_second into new.episode_id, new.at_second from app.notices n
      where n.owner_id = new.owner_id and n.kind = 'strike' order by n.created_at desc, n.id desc limit 1;
  end if;
  -- created_at is the transaction's own moment, so what is equal in all of this was one act.
  new.head_id := (select n.id from app.notices n where (n.owner_id, n.created_at, n.kind, n.rule) = (new.owner_id, new.created_at, new.kind, new.rule) and n.head_id is null);
  if new.head_id is null then
    insert into app.inbox (id, account_id, kind, event_key, note, ring_at)
      values (new.id, new.owner_id, case when new.kind in ('warning', 'strike') then 'strike' else 'decision' end, 'notice:' || new.id, new.rule, new.created_at);
  end if;
  return new;
end $$;
create trigger tell_owner before insert on app.notices for each row execute function app.tell_owner();
-- A machine's match writes the place after its hold.
create function app.tell_second() returns trigger language plpgsql security definer set search_path = '' as $$
begin update app.notices set at_second = new.at_second where restriction_id = new.restriction_id and at_second is null; return null; end $$;
create trigger tell_second after insert on app.print_matches for each row execute function app.tell_second();

-- Who may open a notice: its owner, and whoever has the right "notices" in that channel, for what is about the channel's things.
create function app.may_hear(p_owner uuid, p_kind text) returns boolean language sql stable security definer set search_path = '' as $$
  select p_owner = app.me() or (p_kind in ('drama', 'episode', 'channel') and exists (select from app.channels c where c.owner_id = p_owner and app.may_studio(c.id, 'notices'))) $$;
create policy notices_team on app.notices for select to app_user using (app.may_hear(owner_id, target_kind));

-- How an appeal against a notice of the caller stands: possible as long as one can be sent, then open, upheld or overturned.
create function app.appeal_state(n app.notices) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select coalesce(a.outcome, 'open') from app.appeals a where a.restriction_id = n.restriction_id),
    case when n.kind in ('removed', 'channel_ended') and app.appeal_until(n.kind, n.created_at) > now()
      and exists (select from app.restrictions r where r.id = n.restriction_id and r.by_id is not null)
      and not exists (select from app.restriction_lifts l where l.restriction_id = n.restriction_id) then 'possible' end)
  where n.owner_id = app.me() $$;
-- An appeal for one line of a notice, or for all that are still open to one. Each line is judged and comes back alone.
create function app.appeal_lines(p_notice uuid, p_text text, p_line uuid, out id uuid, out lines integer) language plpgsql security definer set search_path = '' as $$
declare n app.notices; v_id uuid;
begin
  for n in select x.* from app.notices x where x.owner_id = app.me() and p_notice in (x.id, x.head_id) and x.id = coalesce(p_line, x.id) order by x.id loop
    lines := coalesce(lines, 0);
    continue when app.appeal_state(n) is distinct from 'possible';
    v_id := app.appeal(n.id, p_text); id := coalesce(id, v_id); lines := lines + 1;
  end loop;
  if lines is null then raise exception 'no such notice' using errcode = 'TS001'; end if;
  if lines = 0 then raise exception 'no appeal is open for this' using errcode = 'TS004'; end if;
end $$;
revoke all on function app.appeal_until(text, timestamptz), app.tell_owner(), app.tell_second(), app.may_hear(uuid, text), app.appeal_state(app.notices), app.appeal_lines(uuid, text, uuid) from public;
grant execute on function app.appeal_until(text, timestamptz), app.may_hear(uuid, text), app.appeal_state(app.notices), app.appeal_lines(uuid, text, uuid) to app_user;
