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
  when (new.ai_marks @> '{"ai": true}') execute function app.mark_ai();
create function app.keep_ai_label() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.ai_made is distinct from true
     and exists (select from app.media_assets m where m.drama_id = new.id and m.ai_marks @> '{"ai": true}') then
    new.ai_made := true;
  end if;
  return new;
end $$;
create trigger keep_ai_label before update of ai_made on app.dramas for each row execute function app.keep_ai_label();

-- The verdict that counts for one exact file: a person's newest, else the machine's newest, else none.
create function app.media_verdict(p_asset uuid, p_sha256 text) returns text language sql stable set search_path = '' as $$
  select verdict from app.safety_verdicts where asset_id = p_asset and sha256 = p_sha256
  order by (staff_id is not null) desc, created_at desc, id desc limit 1
$$;

-- Nothing becomes ready without a pass on that exact file, whatever code asks.
create function app.guard_ready() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.state = 'ready' and app.media_verdict(new.id, new.sha256) is distinct from 'pass' then
    raise exception 'no pass on this exact file' using errcode = 'check_violation';
  end if;
  return new;
end $$;
create trigger guard_ready before update of state, sha256 on app.media_assets for each row execute function app.guard_ready();

-- The package an attempt is writing. Cleared when the asset takes it over; what stays on an ended job is a stray for the sweep.
alter table app.media_jobs add column package text check (package ~ '^[0-9a-f]{32}$');
create index media_jobs_stray_idx on app.media_jobs (id) where package is not null;

-- The one door to ready: with a pass the file goes live where it belongs, otherwise it waits for a person.
create function app.settle_media(p_asset uuid) returns text language plpgsql set search_path = '' as $$
declare m app.media_assets; v_verdict text;
begin
  select * into strict m from app.media_assets where id = p_asset for update;
  v_verdict := app.media_verdict(m.id, m.sha256);
  if v_verdict is distinct from 'pass' then
    update app.media_assets set state = 'review', updated_at = now(),
      reason = case v_verdict when 'block' then 'SAFETY_BLOCKED' else 'SAFETY_REVIEW' end where id = m.id;
    return 'review';
  end if;
  update app.media_assets set state = 'ready', reason = null, updated_at = now() where id = m.id;
  -- An older upload that finishes late never replaces a newer one.
  update app.episodes e set media_id = m.id, updated_at = now() where e.id = m.episode_id
    and not exists (select from app.media_assets n where n.id = e.media_id and n.created_at > m.created_at);
  update app.dramas d set cover_id = m.id, updated_at = now() where d.id = m.drama_id and m.kind = 'cover'
    and not exists (select from app.media_assets n where n.id = d.cover_id and n.created_at > m.created_at);
  update app.dramas d set trailer_id = m.id, updated_at = now() where d.id = m.drama_id and m.kind = 'trailer'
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
    update app.media_assets set state = 'rejected', reason = 'SAFETY_REJECTED', package = null, digest = null, manifest = null,
      updated_at = now() where id = m.id;
    return 'rejected';
  end if;
  if m.package is not null then return app.settle_media(m.id); end if;
  update app.media_assets set state = 'queued', reason = null, generation = m.generation + 1, updated_at = now() where id = m.id;
  insert into app.media_jobs (asset_id, generation) values (m.id, m.generation + 1);
  return 'queued';
end $$;
create index media_assets_review_idx on app.media_assets (updated_at, id) where state = 'review';

revoke all on function app.media_verdict(uuid, text), app.settle_media(uuid), app.decide_media(uuid, text, text, uuid) from public;
grant execute on function app.media_verdict(uuid, text), app.settle_media(uuid), app.decide_media(uuid, text, text, uuid) to app_worker;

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
