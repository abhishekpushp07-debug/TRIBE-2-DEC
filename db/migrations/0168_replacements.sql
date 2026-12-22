-- VD-220 · A new video in an episode. Only the pointer to the file moves, so link, number, counts, places and lists stay. The
-- file that was sent last wins as soon as every check has passed it; the one before it can come back for seven days.
alter table app.media_assets
  add column sent_by uuid references app.accounts (id) default app.me(),      -- null: a program made it
  add column why text check (why in ('picture', 'sound', 'cut', 'mistake', 'rights', 'other')), -- why it replaces another: for the studio
  add column note text check (char_length(note) between 1 and 200),           -- what viewers read beside it, the only thing they see of all this
  add column replaced_at timestamptz;                                         -- another file took its place then; null while it is live or never was
grant insert (why, note) on app.media_assets to app_user;
create index media_assets_sender_idx on app.media_assets (sent_by);
create index media_assets_replaced_idx on app.media_assets (replaced_at) where replaced_at is not null and package is not null;

-- One line for each time an episode changed its video. The reason and the note stand with the file.
create table app.replacements (
  id         uuid primary key default uuidv7(),
  episode_id uuid not null references app.episodes (id) on delete cascade,
  media_id   uuid not null references app.media_assets (id) on delete cascade, -- the file that took the place
  by_id      uuid references app.accounts (id),                             -- null: that person has left Tribe
  back       boolean not null,                                              -- an older file was brought back
  created_at timestamptz not null default now()
);
create index replacements_episode_idx on app.replacements (episode_id, id);
create index replacements_file_idx on app.replacements (media_id);
create index replacements_by_idx on app.replacements (by_id);
alter table app.replacements enable row level security; alter table app.replacements force row level security;
create policy replacements_own    on app.replacements for select to app_user using (exists (select from app.episodes e join app.dramas d on d.id = e.drama_id where e.id = episode_id and app.may_studio(d.channel_id, 'read')));
create policy replacements_worker on app.replacements for select to app_worker using ((select app.worker_id()) is not null);
create policy replacements_writer on app.replacements for insert to owner_migrator with check (pg_trigger_depth() > 0);
create policy replacements_erase  on app.replacements for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
grant select on app.replacements to app_user, app_worker;
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, sets, why) values ('replacements', 'by_id = $1', 0, 'by_id = null', 'the episode keeps its history without the name');
update app.data_map set sets = sets || ', note = null', takes = takes || ', note' where relation = 'media_assets';
alter table app.data_map force row level security;

-- Whoever moves the pointer: the old file begins its seven days, the new one ends them, and the history has its line.
create function app.file_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into app.replacements (episode_id, media_id, by_id, back)
    select new.id, m.id, coalesce(app.me(), m.sent_by, m.owner_id), m.replaced_at is not null from app.media_assets m where m.id = new.media_id;
  update app.media_assets set replaced_at = case when id = old.media_id then now() end where id in (old.media_id, new.media_id);
  return null;
end $$;
create trigger file_changed after update of media_id on app.episodes for each row when (old.media_id <> new.media_id) execute function app.file_changed();

-- Why the caller may not put a video in its place: it is not there for them, their role does not reach this, the platform took it
-- down, its seven days are over, or it is not ready. Null: they may, as a yes to one that waits or as the way back. What was taken
-- down stays down: a file that a case names and that nobody has cleared, whatever became of its episode since.
create function app.video_refusal(p_media uuid) returns text language sql stable security definer set search_path = '' as $$
  select case when m.id is null or not app.may_studio(d.channel_id, 'read') then 'TS001'
      when not app.may_studio(d.channel_id, 'release') then 'TS003'
      when m.reason like 'SAFETY%' or exists (select from app.cases c where c.target_kind = 'episode' and c.target_id = m.episode_id and c.media_id = m.id
        and coalesce(c.decision, 'remove') = 'remove' and not exists (select from app.appeals a where a.case_id = c.id and a.outcome = 'overturned')) then 'TR002'
      when m.replaced_at < now() - interval '7 days' then 'TR008'
      when m.state <> 'ready' then 'TR004' end
    from (values (p_media)) v (id) left join app.media_assets m on m.id = v.id left join app.dramas d on d.id = m.drama_id $$;
create function app.guard_file() returns trigger language plpgsql set search_path = '' as $$
declare v_code text := case when new.media_id is null then 'TR004' else app.video_refusal(new.media_id) end;
begin
  if v_code is not null then raise exception 'this video cannot take the place' using errcode = v_code; end if;
  return new;
end $$;
create trigger guard_file before update of media_id on app.episodes for each row
  when (session_user = 'app_user' and new.media_id is distinct from old.media_id) execute function app.guard_file();

-- Whatever puts a file in its place locks in the order of a hide: the drama, the episode, the file.
create function app.hold_place(p_asset uuid) returns void language plpgsql set search_path = '' as $$
declare v_drama uuid; v_episode uuid;
begin
  select drama_id, episode_id into v_drama, v_episode from app.media_assets where id = p_asset;
  perform from app.dramas where id = v_drama for no key update;
  perform from app.episodes where id = v_episode for no key update;
end $$;
create or replace function app.settle_media(p_asset uuid) returns text language plpgsql set search_path = '' as $$
declare m app.media_assets; v_verdict text; v_judge text;
begin
  perform app.hold_place(p_asset);
  select * into strict m from app.media_assets where id = p_asset for update;
  v_verdict := app.media_verdict(m.id, m.sha256);
  if v_verdict is distinct from 'pass' then
    v_judge := (select v.judge from app.safety_verdicts v where v.asset_id = m.id and v.sha256 = m.sha256 order by v.created_at desc, v.id desc limit 1);
    update app.media_assets set state = 'review', updated_at = now(),
      reason = case when v_verdict = 'block' then 'SAFETY_BLOCKED' when v_judge = 'away' then 'JUDGE_AWAY' when v_judge = 'film' then 'DIFFERENT_FILM'
        else 'SAFETY_REVIEW' end where id = m.id;
    return 'review';
  end if;
  update app.media_assets set state = 'ready', reason = null, updated_at = now() where id = m.id;
  -- The one sent last wins, in whatever order they finish. An episode that is planned, or went out on the pass of the file it
  -- has, keeps that file until its creator says yes to the new one.
  update app.episodes e set media_id = m.id, updated_at = now() where e.id = m.episode_id and e.state <> 'removed'
    and exists (select from app.dramas d where d.id = e.drama_id and d.state <> 'removed')
    and (e.media_id is null or e.state = 'draft' or e.published_at < m.created_at)
    and not exists (select from app.media_assets n where n.episode_id = e.id and n.state = 'ready' and (n.created_at, n.id) > (m.created_at, m.id));
  update app.media_assets o set state = 'rejected', reason = 'SUPERSEDED', package = null, digest = null, manifest = null, files = null, updated_at = now()
    from app.episodes e where e.id = m.episode_id and o.episode_id = e.id and o.state = 'ready' and o.replaced_at is null and o.id is distinct from e.media_id
      and exists (select from app.media_assets n where n.episode_id = e.id and n.state = 'ready' and (n.created_at, n.id) > (o.created_at, o.id));
  -- An older cover or trailer that finishes late never replaces a newer one.
  update app.dramas d set cover_id = m.id, updated_at = now() where d.id = m.drama_id and m.kind = 'cover' and d.state <> 'removed'
    and not exists (select from app.media_assets n where n.id = d.cover_id and n.created_at > m.created_at);
  update app.dramas d set trailer_id = m.id, updated_at = now() where d.id = m.drama_id and m.kind = 'trailer' and d.state <> 'removed'
    and not exists (select from app.media_assets n where n.id = d.trailer_id and n.created_at > m.created_at);
  return (select case a.state when 'ready' then 'ready' else 'superseded' end from app.media_assets a where a.id = m.id);
end $$;
create or replace function app.decide_media(p_asset uuid, p_sha256 text, p_verdict text, p_staff uuid) returns text
  language plpgsql set search_path = '' as $$
declare m app.media_assets;
begin
  if p_verdict is null or p_verdict not in ('pass', 'block') then raise exception 'the verdict is pass or block' using errcode = '22023'; end if;
  perform app.hold_place(p_asset);
  select * into m from app.media_assets where id = p_asset for update;
  if m.state is distinct from 'review' or m.sha256 is distinct from p_sha256 then return 'stale'; end if;
  if m.owner_id = p_staff then return 'self'; end if;
  insert into app.safety_verdicts (asset_id, sha256, verdict, judge, policy, worst, staff_id)
    values (m.id, m.sha256, p_verdict, 'staff', 'person', case p_verdict when 'block' then 1 else 0 end, p_staff);
  insert into app.audit_log (actor_kind, actor_ref, action, subject, detail)
    values ('operator', p_staff::text, 'media.decided', m.id::text, jsonb_build_object('verdict', p_verdict, 'sha256', m.sha256));
  if p_verdict = 'block' then
    update app.media_jobs set package = m.package where asset_id = m.id and generation = m.generation;
    update app.media_assets set state = 'rejected', reason = 'SAFETY_REJECTED', package = null, digest = null, manifest = null, files = null,
      updated_at = now() where id = m.id;
    return 'rejected';
  end if;
  if m.package is not null then return app.settle_media(m.id); end if;
  update app.media_assets set state = 'queued', reason = null, generation = m.generation + 1, updated_at = now() where id = m.id;
  insert into app.media_jobs (asset_id, generation) values (m.id, m.generation + 1);
  return 'queued';
end $$;
revoke all on function app.file_changed(), app.guard_file(), app.hold_place(uuid), app.video_refusal(uuid) from public;
grant execute on function app.hold_place(uuid) to app_worker;
grant execute on function app.video_refusal(uuid) to app_user;

-- The switch itself moves no file and blocks no address: what plays now ends on the old file, what starts takes the new one. An
-- episode that leaves the public state takes all its files along, the one of last week too. p_asset is a file or its episode.
create or replace function app.reseal(p_drama uuid, p_asset uuid) returns void language plpgsql set search_path = '' as $$
declare v_moves jsonb;
begin
  with old as (select id, package from app.media_assets where drama_id = p_drama and package is not null and (p_asset is null or p_asset in (id, episode_id)) order by id for update),
    new as (update app.media_assets m set package = replace(gen_random_uuid()::text, '-', '') from old where m.id = old.id returning m.id, m.package)
  select jsonb_object_agg(old.package, new.package) into v_moves from old join new using (id);
  if v_moves is not null then perform app.edge_purge(p_drama, v_moves); end if;
end $$;
create or replace function app.episode_left() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- In a drama that is off show already the files have moved: its creator may hide or change episodes there without moving them again.
  if new.state in ('published', 'hidden') and not new.held
    and not exists (select from app.dramas where id = old.drama_id and state = 'published' and not held) then return null; end if;
  insert into app.episodes_gone values (old.id, now()) on conflict (episode_id) do update set at = excluded.at;
  perform app.reseal(old.drama_id, old.id);
  return null;
end $$;
drop trigger episode_left on app.episodes;
create trigger episode_left after update of state, held on app.episodes for each row
  when (old.state = 'published' and not old.held and old.media_id is not null and (new.state <> 'published' or new.held)) execute function app.episode_left();
-- The shared free addresses of the file of last week follow the free number as well.
create or replace function app.free_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  with p as (select m.package, e.number <= new.free_episodes and new.rating is distinct from 'UA16' as open
      from app.episodes e join app.media_assets m on m.episode_id = e.id and m.state = 'ready'
      where e.drama_id = new.id and m.package is not null and e.number <= greatest(old.free_episodes, new.free_episodes)),
    back as (delete from app.edge_blocks b using p where b.kind = 'free' and b.name = p.package and p.open)
  insert into app.edge_blocks select 'free', package, now() + interval '72 hours' from p where not open on conflict (kind, name) do update set until = excluded.until;
  return null;
end $$;
