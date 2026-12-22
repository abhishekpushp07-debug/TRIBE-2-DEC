-- VD-320 · The small code on a locked episode. It is chance alone and names nobody; staff who hold a case about the drama can
-- ask which play it was. One code for a phone, a drama and a day of India, so asking for a pass again keeps it.
create table app.play_marks (
  code       text primary key check (code ~ '^[346789A-HJ-NP-RT-Y]{6}$'),    -- without 0 O 1 I 2 Z 5 S
  account_id uuid,                                                           -- null once the account is erased
  session_id uuid,
  drama_id   uuid not null,
  day        date not null,
  from_at    timestamptz not null default now(),
  seen_at    timestamptz not null default now(),                             -- the last pass that carried it
  unique (account_id, drama_id, session_id, day)
);
create index play_marks_day_idx on app.play_marks (day);
alter table app.play_marks enable row level security; alter table app.play_marks force row level security;
create policy play_marks_erase  on app.play_marks for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
create policy play_marks_worker on app.play_marks for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, delete on app.play_marks to app_worker;
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, sets, why, label, takes) values
  ('play_marks', 'account_id = $1', 0, 'account_id = null, session_id = null', 'the code of a play lives 180 days; without the account it names nobody', 'Codes of plays / प्ले के कोड', 'code, drama_id, from_at, seen_at');
alter table app.data_map force row level security;

-- The caller's code for this play: the one it has, else the first of these that is free. Two calls at once end with one code.
create function app.mark_play(p_drama uuid, p_session uuid, p_codes text[]) returns text language plpgsql security definer set search_path = '' as $$
declare v_code text; v_day date := (now() at time zone 'Asia/Kolkata')::date;
begin
  for i in 1..3 loop
    update app.play_marks set seen_at = now() where account_id = app.me() and drama_id = p_drama and session_id = p_session and day = v_day returning code into v_code;
    exit when found;
    insert into app.play_marks (code, account_id, session_id, drama_id, day)
      select c, app.me(), p_session, p_drama, v_day from unnest(p_codes) c where not exists (select from app.play_marks m where m.code = c) limit 1
      on conflict do nothing returning code into v_code;
    exit when found;
  end loop;
  return v_code;
end $$;
-- For the one who holds the case, and only about its own drama. Every look is a line in the staff log.
create function app.find_play(p_case uuid, p_code text) returns app.play_marks language plpgsql security definer set search_path = '' as $$
declare c app.cases := app.staff_case(p_case, (select version from app.cases where id = p_case)); v app.play_marks;
begin
  if c.owner_id is distinct from app.me() or c.state <> 'acknowledged' then raise exception 'take the case first' using errcode = 'TS003'; end if;
  select m.* into v from app.play_marks m join app.dramas d on d.id = m.drama_id where m.code = p_code and case c.target_kind
    when 'drama' then d.id = c.target_id when 'channel' then d.channel_id = c.target_id
    when 'episode' then exists (select from app.episodes e where e.id = c.target_id and e.drama_id = d.id) else false end;
  if v.code is null then raise exception 'no such play' using errcode = 'TS001'; end if;
  perform app.log_act('play.find', c.id, v.account_id, 'mark');
  return v;
end $$;

-- VD-321.08 · A phone holds locked downloads while one of its download passes runs. The API counts them behind the pass lock (0024).
alter table app.passes add column download boolean not null default false;
create policy passes_program on app.passes      for all    to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
create policy lines_program  on app.edge_blocks for all    to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
create policy blocks_program on app.pass_blocks for select to owner_migrator using ((select app.by_program()));
create function app.download_phones() returns table (id uuid, device text) language sql stable security definer set search_path = '' as $$
  select s.id, s.device_label from app.sessions s where s.account_id = app.me() and s.revoked_at is null and exists (select from app.passes p
    where p.viewer_id = s.account_id and p.session_id = s.id and p.download and not p.over and p.ends_at > now()) order by s.created_at, s.id $$;
create function app.free_phone(p_session uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  update app.passes set over = true where viewer_id = app.me() and session_id = p_session and download and not over and ends_at > now();
  if found then perform app.pass_lines(app.me()); end if;
end $$;
revoke all on function app.mark_play(uuid, uuid, text[]), app.find_play(uuid, text), app.download_phones(), app.free_phone(uuid) from public;
grant execute on function app.mark_play(uuid, uuid, text[]), app.find_play(uuid, text), app.download_phones(), app.free_phone(uuid) to app_user;
