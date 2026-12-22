-- Back to posts without pictures. The files of pictures go with their rows; the orphans' round (VD-205.05) clears the store.
alter table app.data_map no force row level security;
update app.data_map set mine = replace(mine, ' union all select x.id from app.posts x where x.owner_id = $1', '') where relation = 'cases';
update app.data_map set sets = replace(sets, $q$, pictures = '{}'$q$, '') where relation = 'posts';
update app.data_map set mine = replace(mine, '(episode_id, drama_id, post_id)', '(episode_id, drama_id)') where relation = 'media_assets';
alter table app.data_map force row level security;
create or replace function app.case_files(p_case uuid) returns table (id uuid, kind text, episode_id uuid, state text, sha256 text, object_key text, package text)
language plpgsql security definer set search_path = '' as $$
declare v app.cases;
begin
  select * into v from app.cases c where c.id = p_case and case when c.sealed then app.has_role('child_safety') else app.has_role('reviewer', 'senior') end;
  if v.id is null then raise exception 'no such case' using errcode = 'TS001'; end if;
  perform app.log_act('case.files', p_case, null, v.category);
  return query select a.id, a.kind, a.episode_id, a.state, a.sha256, a.object_key, a.package from app.media_assets a
    where v.target_id = case v.target_kind when 'episode' then a.episode_id when 'drama' then a.drama_id when 'account' then a.owner_id
      when 'channel' then (select d.channel_id from app.dramas d where d.id = a.drama_id) end order by a.created_at limit 500;
end $$;
create or replace function app.settle_hold(p_kind text, p_id uuid) returns void language plpgsql set search_path = '' as $$
declare v_channel uuid;
begin
  case p_kind
    when 'episode' then
      perform from app.episodes where id = p_id for update;
      update app.episodes set held = app.restricted('episode', p_id) where id = p_id;
    when 'drama' then perform app.settle_dramas(array[p_id]);
    when 'channel', 'account' then
      select id into v_channel from app.channels where case p_kind when 'channel' then id else owner_id end = p_id for update;
      update app.channels c set held = t.held from (select app.restricted('channel', x.id) or app.restricted('account', x.owner_id) as held
        from app.channels x where x.id = v_channel) t where c.id = v_channel;
      perform app.settle_dramas(array(select id from app.dramas where channel_id = v_channel));
    else null;                                                               -- comments: their own table asks app.restricted()
  end case;
end $$;
create or replace function app.owner_of(p_kind text, p_id uuid) returns uuid language plpgsql stable set search_path = '' as $$
declare v uuid;
begin
  case p_kind
    when 'drama' then select owner_id into v from app.dramas where id = p_id;
    when 'episode' then select owner_id into v from app.episodes where id = p_id;
    when 'channel' then select owner_id into v from app.channels where id = p_id;
    when 'account' then select id into v from app.accounts where id = p_id;
    when 'comment' then
      if to_regclass('app.comments') is not null then execute 'select account_id from app.comments where id = $1' into v using p_id; end if;
    else null;
  end case;
  return v;
end $$;
create or replace function app.words_of(p_kind text, p_id uuid) returns text language plpgsql stable set search_path = '' as $$
declare v text;
begin
  case p_kind
    when 'drama' then select concat_ws(E'\n', title, synopsis) into v from app.dramas where id = p_id;
    when 'episode' then select title into v from app.episodes where id = p_id;
    when 'channel' then select concat_ws(E'\n', name, bio) into v from app.channels where id = p_id;
    when 'comment' then
      if to_regclass('app.comments') is not null then execute 'select body from app.comments where id = $1' into v using p_id; end if;
    else null;
  end case;
  return v;
end $$;
create or replace function app.reportable(p_kind text, p_id uuid) returns boolean language plpgsql stable set search_path = '' as $$
declare v_ok boolean := p_kind = 'service';
begin
  case p_kind
    when 'drama' then select published_at is not null into v_ok from app.dramas where id = p_id;
    when 'episode' then select published_at is not null into v_ok from app.episodes where id = p_id;
    when 'channel' then select true into v_ok from app.channels where id = p_id;
    when 'account' then select true into v_ok from app.accounts where id = p_id;
    when 'comment' then
      if to_regclass('app.comments') is not null then execute 'select true from app.comments where id = $1' into v_ok using p_id; end if;
    else null;
  end case;
  return coalesce(v_ok, false);
end $$;
do $$ declare t text; v_kinds text; begin                               -- rows about posts stay; the check binds new ones only
  foreach t in array array['cases', 'restrictions'] loop
    select pg_get_expr(k.conbin, k.conrelid) into strict v_kinds from pg_catalog.pg_constraint k where k.conrelid = ('app.' || t)::regclass and k.conname = t || '_target_kind_check';
    execute format('alter table app.%I drop constraint %I, add constraint %2$I check (%s) not valid', t, t || '_target_kind_check', replace(v_kinds, $q$ OR (target_kind = 'post'::text)$q$, ''));
  end loop;
end $$;
drop trigger post_left on app.posts;
drop function app.post_left();
create or replace function app.asset_left() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.package is not distinct from old.package then perform app.reseal(old.drama_id, old.id); return null; end if;
  perform app.edge_purge(old.drama_id, jsonb_build_object(old.package, null));
  return null;
end $$;
create or replace function app.reseal(p_drama uuid, p_asset uuid) returns void language plpgsql set search_path = '' as $$
declare v_moves jsonb;
begin
  with old as (select id, package from app.media_assets where drama_id = p_drama and package is not null and (p_asset is null or id = p_asset) order by id for update),
    new as (update app.media_assets m set package = replace(gen_random_uuid()::text, '-', '') from old where m.id = old.id returning m.id, m.package)
  select jsonb_object_agg(old.package, new.package) into v_moves from old join new using (id);
  if v_moves is not null then perform app.edge_purge(p_drama, v_moves); end if;
end $$;
drop trigger post_write on app.posts;
create or replace function app.post_write() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_me uuid := app.actor_id();
begin
  if session_user <> 'app_user' then return new; end if;
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended(v_me::text, 34));
    -- A post that is already there goes on as an update.
    if not exists (select from app.posts where id = new.id)
      and 10 <= (select count(*) from app.posts where owner_id = v_me and created_at > now() - interval '1 day') then
      raise exception 'too many posts' using errcode = 'TR033';
    end if;
  elsif old.state = 'deleted' then
    raise exception 'deleted' using errcode = '42501';
  elsif new.state = 'deleted' then
    new.body := ''; new.plain := ''; new.choices := null; new.closes_at := null; new.reason := null;
    return new;
  else
    if new.choices is distinct from old.choices then
      perform pg_advisory_xact_lock(hashtextextended(new.id::text, 35));     -- votes hold it shared
      if exists (select from app.votes where target_id = new.id) then raise exception 'votes are in' using errcode = 'TR031'; end if;
    end if;
    new.edited_at := now();
  end if;
  new.reason := case when tg_op = 'UPDATE' and old.state = 'hidden' then null else coalesce(app.held_word(new.plain, null), new.reason) end;
  new.state := case when tg_op = 'UPDATE' and old.state = 'hidden' then 'hidden' when new.reason is null then 'shown' else 'held' end;
  return new;
end $$;
create trigger post_write before insert or update on app.posts for each row execute function app.post_write();
drop policy media_posts on app.media_assets;
alter policy media_owner on app.media_assets with check (owner_id = (select app.me()) and exists (select from app.dramas d where d.id = drama_id and d.owner_id = (select app.me())));
alter policy posts_public on app.posts using (state = 'shown' and publish_at <= now() and exists (select from app.channels c where c.id = channel_id));
drop function app.pictures_ready(uuid, uuid[]);
alter table app.posts drop constraint posts_state_check, add constraint posts_state_check check (state in ('shown', 'held', 'hidden', 'deleted'));
alter table app.posts no force row level security;
update app.posts set state = 'hidden', reason = null where held and state <> 'deleted';  -- what staff took off show stays off it
alter table app.posts force row level security;
alter table app.posts drop constraint posts_wiped_check, drop column held, drop column pictures;
alter table app.media_assets no force row level security;
delete from app.media_assets where post_id is not null;
alter table app.media_assets force row level security;
alter table app.media_assets drop constraint media_assets_home_check, drop column post_id, alter column drama_id set not null;
