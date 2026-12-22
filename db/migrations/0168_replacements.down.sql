-- Lost are the history of every replacement, who sent a file and why, the notes for viewers, and the days an old file still has: those
-- files stay in the store until somebody removes them.
drop trigger file_changed on app.episodes; drop trigger guard_file on app.episodes; drop trigger episode_left on app.episodes;
create or replace function app.settle_media(p_asset uuid) returns text language plpgsql set search_path = '' as $$
declare m app.media_assets; v_verdict text;
begin
  select * into strict m from app.media_assets where id = p_asset for update;
  perform from app.dramas where id = m.drama_id for share; -- a removal that has begun is waited for and then seen
  v_verdict := app.media_verdict(m.id, m.sha256);
  if v_verdict is distinct from 'pass' then
    update app.media_assets set state = 'review', updated_at = now(),
      reason = case when v_verdict = 'block' then 'SAFETY_BLOCKED'
        when 'away' = (select v.judge from app.safety_verdicts v where v.asset_id = m.id and v.sha256 = m.sha256 order by v.created_at desc, v.id desc limit 1)
          then 'JUDGE_AWAY' else 'SAFETY_REVIEW' end where id = m.id;
    return 'review';
  end if;
  update app.media_assets set state = 'ready', reason = null, updated_at = now() where id = m.id;
  -- An older upload that finishes late never replaces a newer one.
  update app.episodes e set media_id = m.id, updated_at = now() where e.id = m.episode_id and e.state <> 'removed'
    and exists (select from app.dramas d where d.id = e.drama_id and d.state <> 'removed')
    and not exists (select from app.media_assets n where n.id = e.media_id and n.created_at > m.created_at);
  update app.dramas d set cover_id = m.id, updated_at = now() where d.id = m.drama_id and m.kind = 'cover' and d.state <> 'removed'
    and not exists (select from app.media_assets n where n.id = d.cover_id and n.created_at > m.created_at);
  update app.dramas d set trailer_id = m.id, updated_at = now() where d.id = m.drama_id and m.kind = 'trailer' and d.state <> 'removed'
    and not exists (select from app.media_assets n where n.id = d.trailer_id and n.created_at > m.created_at);
  return 'ready';
end $$;
create or replace function app.decide_media(p_asset uuid, p_sha256 text, p_verdict text, p_staff uuid) returns text
  language plpgsql set search_path = '' as $$
declare m app.media_assets;
begin
  if p_verdict is null or p_verdict not in ('pass', 'block') then raise exception 'the verdict is pass or block' using errcode = '22023'; end if;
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
create or replace function app.reseal(p_drama uuid, p_asset uuid) returns void language plpgsql set search_path = '' as $$
declare v_moves jsonb;
begin
  with old as (select id, package from app.media_assets where drama_id = p_drama and package is not null and (p_asset is null or id = p_asset) order by id for update),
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
  perform app.reseal(old.drama_id, old.media_id);
  return null;
end $$;
create trigger episode_left after update of state, held, media_id on app.episodes for each row
  when (old.state = 'published' and not old.held and old.media_id is not null and (new.state <> 'published' or new.held or new.media_id is distinct from old.media_id))
  execute function app.episode_left();
create or replace function app.free_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  with p as (select m.package, e.number <= new.free_episodes and new.rating is distinct from 'UA16' as open
      from app.episodes e join app.media_assets m on m.id = e.media_id
      where e.drama_id = new.id and m.package is not null and e.number <= greatest(old.free_episodes, new.free_episodes)),
    back as (delete from app.edge_blocks b using p where b.kind = 'free' and b.name = p.package and p.open)
  insert into app.edge_blocks select 'free', package, now() + interval '72 hours' from p where not open on conflict (kind, name) do update set until = excluded.until;
  return null;
end $$;
drop function app.file_changed(), app.guard_file(), app.video_refusal(uuid), app.hold_place(uuid);
alter table app.data_map no force row level security;
delete from app.data_map where relation = 'replacements';
update app.data_map set sets = replace(sets, ', note = null', ''), takes = replace(takes, ', note', '') where relation = 'media_assets';
alter table app.data_map force row level security;
drop table app.replacements;
alter table app.media_assets drop column sent_by, drop column why, drop column note, drop column replaced_at;
