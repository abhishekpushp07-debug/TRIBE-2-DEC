-- VD phase 2 · Rules the database keeps for media, whatever code talks to it.

-- What the file says about itself (C2PA content credentials, IPTC digital source type), read before conversion strips it.
alter table app.media_assets add column ai_marks jsonb;

-- A mark that names a trained model sets the drama's AI label, and no edit takes it off again.
create function app.mark_ai() returns trigger language plpgsql set search_path = '' as $$
begin
  update app.dramas set ai_made = true, updated_at = now() where id = new.drama_id and ai_made is distinct from true;
  return null;
end $$;
create trigger mark_ai after update of ai_marks on app.media_assets for each row
  when (new.ai_marks @> '{"ai": "yes"}') execute function app.mark_ai();
create function app.keep_ai_label() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.ai_made is distinct from true
     and exists (select from app.media_assets m where m.drama_id = new.id and m.ai_marks @> '{"ai": "yes"}') then
    new.ai_made := true;
  end if;
  return new;
end $$;
create trigger keep_ai_label before update of ai_made on app.dramas for each row execute function app.keep_ai_label();

-- The verdict that counts for one exact file: a person's newest, else the machine's newest, else none. After two files
-- refused by a person within 30 days a clean score is not enough: a person sees every new file of that creator.
create function app.media_verdict(p_asset uuid, p_sha256 text) returns text language sql stable set search_path = '' as $$
  select case when v.verdict = 'pass' and v.staff_id is null and 2 <= (
      select count(*) from app.media_assets m join app.media_assets o on o.owner_id = m.owner_id
      where m.id = p_asset and o.reason = 'SAFETY_REJECTED' and o.updated_at > now() - interval '30 days')
    then 'review' else v.verdict end
  from app.safety_verdicts v where v.asset_id = p_asset and v.sha256 = p_sha256
  order by (v.staff_id is not null) desc, v.created_at desc, v.id desc limit 1
$$;

-- Nothing becomes ready without a pass on that exact file, whatever code asks.
create function app.guard_ready() returns trigger language plpgsql set search_path = '' as $$
begin
  -- Two steps: a creator's own update must not even look at the verdict function, which only the worker may call.
  if new.state = 'ready' then
    if app.media_verdict(new.id, new.sha256) is distinct from 'pass' then
      raise exception 'no pass on this exact file' using errcode = 'check_violation';
    end if;
  end if;
  return new;
end $$;
create trigger guard_ready before update of state, sha256 on app.media_assets for each row execute function app.guard_ready();

-- Every file of the finished package with its bytes and SHA-256: {"360/000.m4s": [bytes, "sha256"]}. Never public.
alter table app.media_assets add column files jsonb;
-- What the creator should know although the file goes on, such as TOO_QUIET.
alter table app.media_assets add column notes text[] not null default '{}';

-- The package an attempt is writing. Cleared when the asset takes it over; what stays on an ended job is a stray for the sweep.
-- preview: its 360 quality is already there, for its creator alone, as 360/index.m3u8 in that package.
alter table app.media_jobs add column package text check (package ~ '^[0-9a-f]{32}$'), add column preview boolean not null default false;
grant select (package, preview) on app.media_jobs to app_user;
create index media_jobs_stray_idx on app.media_jobs (id) where package is not null;

-- Writes the machine's verdict {verdict, judge, policy, worst, frames} and answers what counts now. A live file that is
-- found unsafe later is closed in the same moment. A plain function, no trigger: the edge purge ignores nested triggers.
create function app.judge_media(p_asset uuid, p_sha256 text, p jsonb) returns text language plpgsql set search_path = '' as $$
declare v_now text;
begin
  insert into app.safety_verdicts (asset_id, sha256, verdict, judge, policy, worst, frames)
    values (p_asset, p_sha256, p ->> 'verdict', p ->> 'judge', p ->> 'policy', (p ->> 'worst')::real, p -> 'frames');
  v_now := app.media_verdict(p_asset, p_sha256);
  if v_now <> 'pass' then
    update app.media_assets set state = 'review', reason = case v_now when 'block' then 'SAFETY_BLOCKED' else 'SAFETY_REVIEW' end,
      updated_at = now() where id = p_asset and sha256 = p_sha256 and state = 'ready';
  end if;
  return v_now;
end $$;

-- The one door to ready: with a pass the file goes live where it belongs, otherwise it waits for a person.
create function app.settle_media(p_asset uuid) returns text language plpgsql set search_path = '' as $$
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

-- VD-224. A person's decision on the exact file they looked at: ready, queued (it was never converted), rejected,
-- stale (another file, or already decided) or self (their own drama).
create function app.decide_media(p_asset uuid, p_sha256 text, p_verdict text, p_staff uuid) returns text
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
create index media_assets_review_idx on app.media_assets (updated_at, id) where state = 'review';

revoke all on function app.media_verdict(uuid, text), app.judge_media(uuid, text, jsonb), app.settle_media(uuid), app.decide_media(uuid, text, text, uuid) from public;
grant execute on function app.media_verdict(uuid, text), app.judge_media(uuid, text, jsonb), app.settle_media(uuid), app.decide_media(uuid, text, text, uuid) to app_worker;

-- VD-223. A cover that is still being checked, or was refused, holds the first release until a good one is there.
create function app.guard_cover() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.state = 'published' and old.published_at is null and new.cover_id is null and exists (
       select from app.media_assets m where m.drama_id = new.id and m.kind = 'cover'
         and m.state in ('queued', 'processing', 'review', 'rejected')) then
    raise exception 'the cover is not ready' using errcode = 'TR004';
  end if;
  return new;
end $$;
create trigger guard_cover before update of state on app.dramas for each row execute function app.guard_cover();

-- A drama shows only a ready file of the right kind as its cover or trailer. The foreign key already keeps it to its own.
create function app.guard_files() returns trigger language plpgsql set search_path = '' as $$
begin
  if (new.cover_id is not null and new.cover_id is distinct from old.cover_id
      and not exists (select from app.media_assets m where m.id = new.cover_id and m.drama_id = new.id and m.kind = 'cover' and m.state = 'ready'))
    or (new.trailer_id is not null and new.trailer_id is distinct from old.trailer_id
      and not exists (select from app.media_assets m where m.id = new.trailer_id and m.drama_id = new.id and m.kind = 'trailer' and m.state = 'ready')) then
    raise exception 'not a ready file of this kind' using errcode = 'TR004';
  end if;
  return new;
end $$;
create trigger guard_files before insert or update of cover_id, trailer_id on app.dramas for each row execute function app.guard_files();
