-- VD-624.06 and VD-624.08: a creator who finds no answer asks our staff. A ticket has two sides and no third: a channel, and staff
-- with the role support. It names nobody else, so no question and no answer can go from one user to another.

-- A role of its own for staff (VD-721.02): it answers tickets and opens nothing else.
alter table app.staff_roles drop constraint staff_roles_role_check,
  add constraint staff_roles_role_check check (role in ('reviewer', 'senior', 'child_safety', 'admin', 'editor', 'support'));

create table app.tickets (
  id              uuid primary key default uuidv7(),
  number          bigint not null unique generated always as identity (start with 10001),  -- what people say to each other
  channel_id      uuid not null references app.channels (id),
  account_id      uuid not null references app.accounts (id),              -- who asked
  drama_id        uuid references app.dramas (id) on delete set null,
  episode_id      uuid references app.episodes (id) on delete set null,
  reason          text not null check (reason ~ '^[A-Za-z][A-Za-z_]{1,40}$'),
  language        text not null check (language in ('en', 'hi')),
  state           text not null default 'open' check (state in ('open', 'answered')),
  version         integer not null default 1,                              -- two staff members never answer the same page twice
  opened_at       timestamptz not null default now(),
  due_at          timestamptz not null,
  first_answer_at timestamptz,
  handler_id      uuid references app.accounts (id)                        -- the staff member on it; never shown to the creator
);
create index tickets_channel_idx on app.tickets (channel_id, opened_at desc);
create index tickets_account_idx on app.tickets (account_id);
create index tickets_drama_idx on app.tickets (drama_id);
create index tickets_episode_idx on app.tickets (episode_id);
create index tickets_handler_idx on app.tickets (handler_id);
create index tickets_due_idx on app.tickets (due_at, number) where state = 'open';
create index tickets_opened_idx on app.tickets (opened_at);
create table app.ticket_lines (
  id         uuid primary key default uuidv7(),
  ticket_id  uuid not null references app.tickets (id) on delete cascade,
  account_id uuid references app.accounts (id),                            -- null: our staff wrote it; the staff log says who
  language   text not null check (language in ('en', 'hi')),
  body       text not null check (char_length(body) between 1 and 2000),
  at         timestamptz not null default now()
);
create index ticket_lines_ticket_idx on app.ticket_lines (ticket_id, id);
create index ticket_lines_account_idx on app.ticket_lines (account_id);

alter table app.tickets      enable row level security; alter table app.tickets      force row level security;
alter table app.ticket_lines enable row level security; alter table app.ticket_lines force row level security;
create policy tickets_channel on app.tickets for select to app_user using (app.may_studio(channel_id, 'notices'));
create policy ticket_lines_channel on app.ticket_lines for select to app_user using (exists (select from app.tickets t where t.id = ticket_id));
do $$ declare t text; begin
  foreach t in array array['tickets', 'ticket_lines'] loop
    execute format('create policy %I on app.%I for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()))', t || '_erase', t);
    execute format('create policy %I on app.%I for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null)', t || '_worker', t);
  end loop;
end $$;
grant select (id, number, channel_id, drama_id, episode_id, reason, language, state, opened_at, due_at) on app.tickets to app_user;
grant select on app.ticket_lines to app_user;
grant select (id, account_id) on app.tickets to app_worker;                 -- whose files leave with an account

alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, why, label, takes) values
  ('tickets', 'account_id = $1', 0, 'questions to our staff, with every line and file of theirs', 'Questions to us / हमसे पूछे सवाल', 'number, reason, state, opened_at'),
  ('ticket_lines', 'account_id = $1', 0, 'what was written in a question of the team', 'Lines of these questions / इन सवालों की बातें', 'body, at');
alter table app.data_map force row level security;

-- In 24 hours, or before a planned release that is nearer: an hour before it, or a fifth of the time that is left. About a drama as
-- a whole, its next planned release counts.
create function app.ticket_due(p_drama uuid, p_episode uuid) returns timestamptz language sql stable set search_path = '' as $$
  select least(now() + interval '24 hours', (select min(r.at - least(interval '1 hour', (r.at - now()) / 5)) from (
    select e.release_at as at from app.episodes e where e.drama_id = p_drama and e.id = coalesce(p_episode, e.id) and e.state = 'scheduled'
    union all select d.release_at from app.dramas d where d.id = p_drama and d.state = 'scheduled') r where r.at > now())) $$;
-- One change at a time for each channel, by somebody who may do it now. A channel of others looks like none.
create function app.ticket_turn(p_channel uuid) returns void language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('ticket:' || p_channel, 0));
  if app.may_studio(p_channel, 'notices') is not true then raise exception 'no such thing' using errcode = 'TS001'; end if;
end $$;
create function app.ticket_full(p_channel uuid) returns boolean language sql stable set search_path = '' as $$
  select count(*) >= 10 from app.tickets t where t.channel_id = p_channel and t.state = 'open' $$;

-- A question about an episode, a drama or the channel. Null: ten are open already.
create function app.ticket_open(p_kind text, p_id uuid, p_reason text, p_language text, p_text text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_channel uuid; v_drama uuid; v_episode uuid; v_id uuid;
begin
  select x.channel, x.drama, x.episode into v_channel, v_drama, v_episode from (
    select d.channel_id as channel, d.id as drama, e.id as episode from app.episodes e join app.dramas d on d.id = e.drama_id where p_kind = 'episode' and e.id = p_id
    union all select d.channel_id, d.id, null from app.dramas d where p_kind = 'drama' and d.id = p_id
    union all select c.id, null, null from app.channels c where p_kind = 'channel' and c.id = p_id) x;
  perform app.ticket_turn(v_channel);
  if app.ticket_full(v_channel) then return null; end if;
  insert into app.tickets (channel_id, account_id, drama_id, episode_id, reason, language, due_at)
    values (v_channel, app.me(), v_drama, v_episode, p_reason, p_language, app.ticket_due(v_drama, v_episode)) returning id into v_id;
  insert into app.ticket_lines (ticket_id, account_id, language, body) values (v_id, app.me(), p_language, p_text);
  return v_id;
end $$;
-- One more line of the creator. After an answer it opens the ticket again, with a new due time. False: no room for it.
create function app.ticket_say(p_ticket uuid, p_language text, p_text text) returns boolean language plpgsql security definer set search_path = '' as $$
declare v app.tickets;
begin
  perform app.ticket_turn((select t.channel_id from app.tickets t where t.id = p_ticket));
  select * into v from app.tickets where id = p_ticket for update;
  if (v.state = 'answered' and app.ticket_full(v.channel_id)) or (select count(*) >= 100 from app.ticket_lines l where l.ticket_id = v.id) then return false; end if;
  insert into app.ticket_lines (ticket_id, account_id, language, body) values (v.id, app.me(), p_language, p_text);
  update app.tickets set version = version + 1, state = 'open',
    due_at = case when v.state = 'open' then v.due_at else app.ticket_due(v.drama_id, v.episode_id) end where id = v.id;
  return true;
end $$;

-- The desk: what is due first, without a word of what was written.
create function app.ticket_desk() returns table (id uuid, number integer, reason text, language text, version integer, "openedAt" timestamptz, "dueAt" timestamptz, taken boolean, mine boolean)
language sql stable security definer set search_path = '' as $$
  select t.id, t.number::integer, t.reason, t.language, t.version, t.opened_at, t.due_at, t.handler_id is not null, coalesce(t.handler_id = app.me(), false)
    from app.tickets t where t.state = 'open' and (select app.has_role('support')) order by t.due_at, t.number limit 100 $$;
-- What was said, for whoever may see the ticket; a time looks as in every answer of ours.
create function app.ticket_talk(p_ticket uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('from', case when l.account_id is null then 'staff' else 'creator' end, 'language', l.language, 'text', l.body,
    'at', to_char(l.at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) order by l.id) from app.ticket_lines l where l.ticket_id = p_ticket $$;
-- The only way to the words for staff: it writes who read them.
create function app.ticket_read(p_ticket uuid) returns table (id uuid, number integer, reason text, language text, state text, version integer, "openedAt" timestamptz, "dueAt" timestamptz,
  taken boolean, mine boolean, "dramaId" uuid, drama text, "episodeId" uuid, episode integer, lines jsonb, files jsonb)
language plpgsql security definer set search_path = '' as $$
declare v app.tickets;
begin
  if not app.has_role('support') then raise exception 'not staff' using errcode = 'TS003'; end if;
  select * into v from app.tickets t where t.id = p_ticket;
  if v.id is null then raise exception 'no such ticket' using errcode = 'TS001'; end if;
  perform app.log_act('ticket.read', v.id, v.account_id, v.reason);
  return query select v.id, v.number::integer, v.reason, v.language, v.state, v.version, v.opened_at, v.due_at, v.handler_id is not null, coalesce(v.handler_id = app.me(), false),
    v.drama_id, (select d.title from app.dramas d where d.id = v.drama_id), v.episode_id, (select e.number from app.episodes e where e.id = v.episode_id), app.ticket_talk(v.id),
    (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'kind', case when f.type like 'image/%' then 'picture' else 'clip' end) order by f.id), '[]')
      from app.ticket_files f where f.ticket_id = v.id and f.state = 'ready');                     -- 0249
end $$;
-- The ticket, locked, for a staff member who may act on it: never the own one or one of a channel they work for.
create function app.staff_ticket(p_ticket uuid, p_version integer) returns app.tickets language plpgsql set search_path = '' as $$
declare v app.tickets;
begin
  if not app.has_role('support') then raise exception 'not staff' using errcode = 'TS003'; end if;
  select * into v from app.tickets where id = p_ticket for update;
  if v.id is null then raise exception 'no such ticket' using errcode = 'TS001'; end if;
  if v.account_id = app.me() or app.may_studio(v.channel_id, 'notices') then raise exception 'another desk answers this' using errcode = 'TS003'; end if;
  if v.version is distinct from p_version then raise exception 'the ticket has changed' using errcode = 'TS002'; end if;
  return v;
end $$;
create function app.ticket_claim(p_ticket uuid, p_version integer) returns integer language plpgsql security definer set search_path = '' as $$
declare v app.tickets := app.staff_ticket(p_ticket, p_version);
begin
  update app.tickets set handler_id = app.me(), version = version + 1 where id = v.id;
  perform app.log_act('ticket.claim', v.id, v.account_id, v.reason);
  return v.version + 1;
end $$;
create function app.ticket_answer(p_ticket uuid, p_version integer, p_language text, p_text text) returns integer language plpgsql security definer set search_path = '' as $$
declare v app.tickets := app.staff_ticket(p_ticket, p_version);
begin
  if v.handler_id is distinct from app.me() then raise exception 'take it first' using errcode = 'TS004'; end if;
  insert into app.ticket_lines (ticket_id, language, body) values (v.id, p_language, p_text);
  update app.tickets set state = 'answered', first_answer_at = coalesce(first_answer_at, now()), version = version + 1 where id = v.id;
  perform app.log_act('ticket.answer', v.id, v.account_id, v.reason);
  return v.version + 1;
end $$;
-- The last 30 days: asked = inDay + late + waiting. late: the first answer took more than a day, or there is none after a day.
create function app.ticket_times() returns table (language text, asked integer, answered integer, "inDay" integer, late integer, waiting integer, "medianMinutes" integer, "slowestMinutes" integer)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.has_role('support', 'senior', 'admin') then raise exception 'not staff' using errcode = 'TS003'; end if;
  return query with t as (select x.language, x.first_answer_at as told, coalesce(x.first_answer_at, now()) - x.opened_at as took from app.tickets x where x.opened_at > now() - interval '30 days')
    select coalesce(t.language, 'all'), count(*)::integer, count(t.told)::integer, (count(*) filter (where t.told is not null and t.took <= interval '24 hours'))::integer,
      (count(*) filter (where t.took > interval '24 hours'))::integer, (count(*) filter (where t.told is null and t.took <= interval '24 hours'))::integer,
      (extract(epoch from percentile_cont(0.5) within group (order by t.took) filter (where t.told is not null)) / 60)::integer, (extract(epoch from max(t.took) filter (where t.told is not null)) / 60)::integer
    from t group by grouping sets ((), (t.language)) order by t.language nulls first;
end $$;

revoke all on function app.ticket_due(uuid, uuid), app.ticket_turn(uuid), app.ticket_full(uuid), app.staff_ticket(uuid, integer) from public;
do $$ declare f text; begin
  foreach f in array array['app.ticket_open(text, uuid, text, text, text)', 'app.ticket_say(uuid, text, text)', 'app.ticket_desk()', 'app.ticket_talk(uuid)', 'app.ticket_read(uuid)', 'app.ticket_claim(uuid, integer)',
      'app.ticket_answer(uuid, integer, text, text)', 'app.ticket_times()'] loop
    execute format('revoke all on function %s from public', f);
    execute format('grant execute on function %s to app_user', f);
  end loop;
end $$;
