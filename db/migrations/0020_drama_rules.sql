-- VD-106, VD-107, VD-110 to VD-120 · What the catalogue needs beyond 0017: handles, suspension, one table of moves, ratings
-- that only rise, episodes that stay free, the first five, and one reason for what is gone.

-- The one question behind every owner rule in these files: may this caller work on the channel? Team roles are added here.
create function app.edits_channel(p_channel uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.channels c where c.id = p_channel and c.owner_id = (select app.me()) and c.state = 'active') $$;
create function app.edits_drama(p_drama uuid) returns boolean language sql stable set search_path = '' as $$
  select exists (select from app.dramas d where d.id = p_drama and app.edits_channel(d.channel_id)) $$;
revoke all on function app.edits_channel(uuid), app.edits_drama(uuid) from public;
grant execute on function app.edits_channel(uuid), app.edits_drama(uuid) to app_user;

-- Names that would pass for the platform, the state or a bank, also with digits and underscores around them and in another
-- spelling: 0 for o, 1 for i or l, rn for m, letters said twice. i and l stay two letters, so rbl and upl are free. The API
-- answers "taken" and never says why. The first list is refused as any part of a handle, both lists as the whole of it.
create function app.handle_shape(p_words text) returns text language sql immutable strict parallel safe set search_path = '' as $$
  select replace(replace(replace(replace(regexp_replace(replace(p_words, 'rn', 'm'), '([a-z])', '\1+', 'g'), 'm+', '(m|rn)+'), 'i+', '[i1]+'), 'l+', '[l1]+'), 'o+', '[o0]+') $$;
create function app.handle_reserved(p_handle text) returns boolean language sql immutable strict parallel safe set search_path = '' as $$
  select p_handle ~ ('(^|[0-9_])(' || part || ')([0-9_]|$)') or p_handle ~ ('^(' || whole || ')[0-9_]*$')
    or regexp_replace(p_handle, '[0-9_]+', '', 'g') ~ ('^(' || whole || ')$')
  from (select app.handle_shape('tribe|admin|administrator|official|support|moderator|staff|aadhaar|government|govt|hdfc|icici|npci|pmo|rbi|sbi|uidai|upi') as part,
    app.handle_shape('about|account|accounts|api|app|billing|channel|contact|copyright|drama|episode|explore|feed|grievance|help|home|legal|login|logout|news|'
      'null|password|payments|press|privacy|public|root|safety|search|security|settings|signin|signup|system|team|terms|undefined|www|certin|incometax|police') as whole) words $$;
alter table app.handles add constraint handles_reserved check (not app.handle_reserved(handle));
-- Two channels never hold handles that look the same: o and 0, l and 1, m and rn, doubled letters, underscores.
create extension btree_gist;
create function app.handle_look(p_handle text) returns text language sql immutable strict parallel safe set search_path = '' as $$
  select regexp_replace(replace(translate(p_handle, '01_', 'ol'), 'rn', 'm'), '(.)\1+', '\1', 'g') $$;
alter table app.handles
  add column look text not null generated always as (app.handle_look(handle)) stored,
  add constraint handles_look_excl exclude using gist (look with =, channel_id with <>);

-- Members the later lanes read. planned_episodes null: not said. listed false: every public list leaves it out, its link works.
alter table app.dramas add unique (id, owner_id);
alter table app.dramas
  add column planned_episodes integer check (planned_episodes between 1 and 500),
  add column listed           boolean not null default true,
  add column next_drama_id    uuid,
  add column rating_floor     text check (rating_floor in ('U', 'UA7', 'UA13', 'UA16')), -- set by staff; the creator cannot go below
  add column ai_locked        boolean not null default false,                              -- staff set the AI label; only they take it off
  add constraint dramas_next_check check (next_drama_id <> id),
  add constraint dramas_next_drama_id_fkey foreign key (next_drama_id, owner_id) references app.dramas (id, owner_id) on delete set null (next_drama_id);
create index dramas_next_idx on app.dramas (next_drama_id, owner_id);
-- An episode's own rating, or null for the drama's. A rating above U names its reason.
alter table app.episodes
  add column synopsis    text not null default '' check (char_length(synopsis) <= 1000),
  add column rating      text check (rating in ('U', 'UA7', 'UA13', 'UA16')),
  add column descriptors text[] not null default '{}'
    check (descriptors <@ array['violence', 'nudity', 'sex', 'language', 'horror', 'substance', 'themes']),
  add constraint episodes_reasons_check check (rating is null or rating = 'U' or cardinality(descriptors) > 0);
grant update (planned_episodes, listed, next_drama_id) on app.dramas to app_user;
grant update (synopsis, rating, descriptors) on app.episodes to app_user;
-- The reasons of a rating: fear is now called horror; nudity and sex are new. Forced row security would hide the old rows.
alter table app.dramas drop constraint dramas_descriptors_check, no force row level security;
update app.dramas set descriptors = array_replace(descriptors, 'fear', 'horror') where 'fear' = any (descriptors);
alter table app.dramas force row level security, add constraint dramas_descriptors_check
  check (descriptors <@ array['violence', 'nudity', 'sex', 'language', 'horror', 'substance', 'themes']);

-- held is what the public sees, of a channel as of a drama and an episode. Nobody writes it by hand: 0036 works it out from the
-- reasons that stand, and a channel that is not active is one of them.
alter table app.channels add column held boolean not null default false, no force row level security;
drop policy channels_public on app.channels;
create policy channels_public on app.channels for select to app_user using (state = 'active' and not held);
alter table app.dramas add column release_at timestamptz, no force row level security;
update app.dramas d set held = true from app.channels c where c.id = d.channel_id and c.state <> 'active' and not d.held;
alter table app.channels force row level security; alter table app.dramas force row level security;
-- A suspended creator reads everything and changes nothing. (0017 already checks the channel when a drama is written.)
create policy channels_active      on app.channels as restrictive for update to app_user using (state = 'active') with check (state = 'active');
create policy handles_active_add   on app.handles  as restrictive for insert to app_user with check (app.edits_channel(channel_id));
create policy handles_active_edit  on app.handles  as restrictive for update to app_user using (app.edits_channel(channel_id)) with check (app.edits_channel(channel_id));
create policy dramas_active        on app.dramas   as restrictive for delete to app_user using (app.edits_channel(channel_id));
create policy episodes_active_add  on app.episodes as restrictive for insert to app_user with check (app.edits_drama(drama_id));
create policy episodes_active_edit on app.episodes as restrictive for update to app_user using (app.edits_drama(drama_id)) with check (app.edits_drama(drama_id));
create policy episodes_active_end  on app.episodes as restrictive for delete to app_user using (app.edits_drama(drama_id));

-- A drama is scheduled as an episode is, and goes out only with every detail set. A rating above U names its reason. A public
-- drama from before that names none stops this migration on purpose: only its creator can say what the reason is.
alter table app.dramas
  drop constraint dramas_state_check,
  add constraint dramas_state_check check (state in ('draft', 'scheduled', 'published', 'hidden', 'removed')),
  add constraint dramas_schedule_check check (state <> 'scheduled' or release_at is not null),
  drop constraint dramas_check,
  add constraint dramas_release_check check (state <> 'published' or published_at is not null),
  add constraint dramas_details_check check (state not in ('scheduled', 'published')
    or (rating is not null and ai_made is not null and cardinality(genres) > 0 and (rating = 'U' or cardinality(descriptors) > 0)));
create index dramas_release_idx on app.dramas (release_at) where state = 'scheduled';
grant update (release_at) on app.dramas to app_user;

-- The one table of moves, for dramas and episodes. Only the platform removes and restores; a removed row is closed to its owner.
create function app.guard_move() returns trigger language plpgsql set search_path = '' as $$
declare v_platform boolean := session_user <> 'app_user';
begin
  if old.state = 'removed' and not v_platform then
    raise exception 'removed by the platform' using errcode = 'TR002';
  end if;
  if new.state <> old.state and (old.state, new.state) not in (('draft', 'scheduled'), ('draft', 'published'), ('scheduled', 'draft'),
      ('scheduled', 'published'), ('published', 'hidden'), ('hidden', 'published')) and not (v_platform and 'removed' in (old.state, new.state)) then
    raise exception 'this move is not allowed' using errcode = 'TR005';
  end if;
  -- The first release, set once and never cleared. Only the platform may name another moment, or write the revision.
  new.published_at := coalesce(old.published_at, case when v_platform then new.published_at end, case when new.state = 'published' then now() end);
  if not v_platform then new.revision := old.revision; end if;
  return new;
end $$;
create trigger guard_move before update on app.dramas for each row execute function app.guard_move(); create trigger guard_move before update on app.episodes for each row execute function app.guard_move();

-- What the platform removed is not its creator's to erase, nor the draft around it: the record and its verdicts stay.
create function app.keep_removed() returns trigger language plpgsql set search_path = '' as $$
begin
  if session_user = 'app_user' and (old.state = 'removed'
      or tg_table_name = 'dramas' and exists (select from app.episodes where drama_id = old.id and state = 'removed')) then
    raise exception 'removed by the platform' using errcode = 'TR002';
  end if;
  return old;
end $$;
create trigger keep_removed before delete on app.dramas for each row execute function app.keep_removed(); create trigger keep_removed before delete on app.episodes for each row execute function app.keep_removed();

-- Rulings 20, 43 and 54: a channel, a drama or an episode that a guest could see and cannot any more says why in one plain
-- word, and nothing else; what nobody ever saw leaves no row. Hidden or held is "unavailable": nobody is told that something is
-- being checked. by_law is written by the platform with a removal. A row stands exactly as long as its thing is away.
alter table app.dramas add column by_law boolean not null default false; alter table app.episodes add column by_law boolean not null default false;
create table app.departures (
  id         uuid primary key,                                               -- the channel, the drama or the episode
  channel_id uuid references app.channels (id) on delete cascade,
  drama_id   uuid references app.dramas (id) on delete cascade,              -- of a drama and of its episodes
  reason     text not null check (reason in ('creator', 'rules', 'legal', 'unavailable')),
  left_at    timestamptz not null default now(),
  check (num_nonnulls(channel_id, drama_id) = 1));
create index departures_channel_idx on app.departures (channel_id); create index departures_drama_idx on app.departures (drama_id);
-- The triggers here and in 0021 run as the migrator, which row security also binds: these policies open only inside a trigger.
create policy channels_pages on app.channels for select to owner_migrator using (pg_trigger_depth() > 0);
create policy dramas_pages   on app.dramas   for select to owner_migrator using (pg_trigger_depth() > 0);
create policy episodes_pages on app.episodes for select to owner_migrator using (pg_trigger_depth() > 0);
create function app.write_departure(p_row app.departures) returns void language plpgsql set search_path = '' as $$
begin
  if p_row.reason is null then delete from app.departures where id = p_row.id; return; end if;
  insert into app.departures as x (id, channel_id, drama_id, reason) values (p_row.id, p_row.channel_id, p_row.drama_id, p_row.reason)
    on conflict (id) do update set reason = excluded.reason where x.reason <> excluded.reason;
end $$;
-- Which word counts: what was decided about the thing itself, then what became of its channel, then that it is away and nothing
-- more. The rows that decide come with 0036, which answers this from them.
create function app.ruled_word(p_kind text, p_id uuid) returns text language sql stable set search_path = '' as $$ select null::text $$;
create function app.drama_word(p app.dramas) returns text language sql stable set search_path = '' as $$
  select case when p.state = 'published' and not p.held then null else coalesce(
    case when p.state = 'removed' and p.by_law then 'legal' when p.state = 'removed' then 'rules' end, app.ruled_word('drama', p.id),
    (select x.reason from app.departures x where x.id = p.channel_id), 'unavailable') end $$;
create function app.episode_word(p app.episodes) returns text language sql stable set search_path = '' as $$
  select case when p.state = 'published' and not p.held then null else coalesce(
    case when p.state = 'removed' and p.by_law then 'legal' when p.state = 'removed' then 'rules' end, app.ruled_word('episode', p.id), 'unavailable') end $$;
create function app.channel_away() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_word text := app.ruled_word('channel', new.id);
begin
  if (old.state <> 'active' or old.held) and not exists (select from app.departures where id = new.id) then return null; end if;
  if v_word is null and 'active' not in (old.state, new.state) and old.state <> new.state then return null; end if; -- the first cause stays
  perform app.write_departure((new.id, new.id, null, case when new.state = 'active' and not new.held then null
    else coalesce(v_word, case new.state when 'active' then 'unavailable' when 'closed' then 'creator' else 'rules' end) end, null)::app.departures);
  return null;
end $$;
create trigger channel_away after update of state, held on app.channels for each row execute function app.channel_away();
create function app.drama_away() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (old.state = 'published' and not old.held) or exists (select from app.departures where id = new.id) then
    perform app.write_departure((new.id, null, new.id, app.drama_word(new), null)::app.departures);
  end if;
  return null;
end $$;
create trigger drama_away after update of state, held, by_law on app.dramas for each row execute function app.drama_away();
create function app.episode_away() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Seen: out while its drama was public, or already out when its drama left.
  if exists (select from app.departures where id = new.id) or (old.state = 'published' and not old.held
      and (exists (select from app.dramas d where d.id = new.drama_id and d.state = 'published' and not d.held)
        or exists (select from app.departures x where x.id = new.drama_id and x.left_at > old.published_at))) then
    perform app.write_departure((new.id, null, new.drama_id, app.episode_word(new), null)::app.departures);
  end if;
  return null;
end $$;
create trigger episode_away after update of state, held, by_law on app.episodes for each row execute function app.episode_away();
alter table app.departures enable row level security; alter table app.departures force row level security;
create policy departures_public on app.departures for select to app_user
  using (not exists (select from app.dramas d where d.id = departures.id) and not exists (select from app.episodes e where e.id = departures.id)
    and not exists (select from app.channels c where c.id = departures.id));
create policy departures_worker on app.departures for select to app_worker using ((select app.worker_id()) is not null);
create policy departures_writer on app.departures for all to owner_migrator using (pg_trigger_depth() > 0) with check (pg_trigger_depth() > 0);
grant select on app.departures to app_user, app_worker;
-- A handle whose channel is away is still known, so its page can say why.
create policy handles_away on app.handles for select to app_user using (exists (select from app.departures x where x.id = handles.channel_id));

-- The owner's rule of the first five, whatever the free number is: which of episodes 1 to 5 keep the later ones in. One counts
-- while it is out, and when the platform took or holds one that was public (ruling 55). One its creator hid does not count.
-- The one answer for the triggers below, the API and the release clock. It names nothing to anyone but the owner and the worker.
create function app.five_missing(p_drama uuid) returns integer[] language sql stable security definer set search_path = '' as $$
  select array(select n from generate_series(1, 5) n where not exists (select from app.episodes e where e.drama_id = p_drama and e.number = n
    and (session_user <> 'app_user' or e.owner_id::text = (select current_setting('try.actor_id', true))) -- whatever later policies let the migrator read
    and (e.state = 'published' and not e.held
      or e.state in ('published', 'removed') and exists (select from app.departures x where x.id = e.id))) order by n) $$;
revoke all on function app.five_missing(uuid) from public;
grant execute on function app.five_missing(uuid) to app_user, app_worker;
-- app.me() answers the API's login only, so this policy of the migrator compares the setting behind it.
create policy episodes_five on app.episodes for select to owner_migrator
  using (number <= 5 and (session_user <> 'app_user' or owner_id::text = (select current_setting('try.actor_id', true))));
create policy departures_five on app.departures for select to owner_migrator using (exists (select from app.episodes e where e.id = departures.id));
revoke all on function app.write_departure(app.departures), app.channel_away(), app.drama_away(), app.episode_away(), app.ruled_word(text, uuid),
  app.drama_word(app.dramas), app.episode_word(app.episodes) from public;

create or replace function app.guard_episode() returns trigger language plpgsql set search_path = '' as $$
declare v_drama text;
begin
  if old.published_at is not null and (new.number, new.drama_id, new.published_at) is distinct from (old.number, old.drama_id, old.published_at) then
    raise exception 'a released episode keeps its number' using errcode = 'TR001';
  end if;
  if new.state = 'published' and old.state <> 'published' then
    perform from app.dramas where id = new.drama_id for share;               -- the free number cannot move meanwhile
    -- What the platform gives back was out before.
    if new.number > 5 and app.five_missing(new.drama_id) <> '{}'
        and not (old.state = 'removed' and exists (select from app.departures where id = new.id)) then
      raise exception 'episodes 1 to 5 come first' using errcode = 'TR003';
    end if;
  elsif new.state = 'hidden' and old.state <> 'hidden' and new.number <= 5 and session_user = 'app_user' then
    -- The lock makes a release of a later episode come before this or after it, never at the same time.
    select state into v_drama from app.dramas where id = new.drama_id for no key update;
    if v_drama in ('published', 'removed') and exists (select from app.episodes where drama_id = new.drama_id and number > 5 and state = 'published') then
      raise exception 'the later episodes go first' using errcode = 'TR003';
    end if;
  end if;
  return new;
end $$;
create function app.guard_release() returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select from app.episodes where drama_id = new.id and number > 5 and state = 'published') and app.five_missing(new.id) <> '{}'
      and not (old.state = 'removed' and exists (select from app.departures where id = new.id)) then
    raise exception 'episodes 1 to 5 come first' using errcode = 'TR003';
  end if;
  return new;
end $$;
create trigger guard_release before update of state on app.dramas for each row
  when (new.state = 'published' and old.state <> 'published') execute function app.guard_release();

-- What a creator said in public is final: a rating only rises, a yes to AI stays, an episode that was free stays free. So is what
-- staff said before that. Staff act through functions of their own (0037), and only as those are they not the creator. The detail
-- of each refusal is the issue the API sends.
create function app.rating_rank(p_rating text) returns integer language sql immutable parallel safe set search_path = '' as $$
  select coalesce(array_position(array['U', 'UA7', 'UA13', 'UA16'], p_rating), 0) $$;
create function app.guard_details() returns trigger language plpgsql set search_path = '' as $$
declare
  v_creator boolean := current_user = 'app_user';
  v_released boolean := old.published_at is not null;
  v_free integer;
begin
  if v_creator and (app.rating_rank(new.rating) < app.rating_rank(new.rating_floor) and new.rating is distinct from old.rating
      or v_released and app.rating_rank(new.rating) < app.rating_rank(old.rating)) then
    raise exception 'the rating only rises' using errcode = 'TR006', detail = jsonb_build_object('path', 'rating', 'code', 'final');
  end if;
  if app.rating_rank(new.rating) < app.rating_rank(new.rating_floor) then new.rating := new.rating_floor; end if;
  if new.rating is distinct from old.rating and app.rating_rank(new.rating) <
      (select max(app.rating_rank(e.rating)) from app.episodes e where e.drama_id = new.id and e.state = 'published') then
    raise exception 'an episode that is out is rated higher' using errcode = 'TR006', detail = jsonb_build_object('path', 'rating', 'code', 'final');
  end if;
  if v_creator and (v_released or old.ai_locked) and old.ai_made and new.ai_made is distinct from true then
    raise exception 'a yes to AI stays' using errcode = 'TR006', detail = jsonb_build_object('path', 'ai_made', 'code', 'final');
  end if;
  if new.free_episodes < old.free_episodes then
    select max(number) into v_free from app.episodes where drama_id = new.id and number <= old.free_episodes and published_at is not null;
    if v_free > new.free_episodes then
      raise exception 'these episodes are already free' using errcode = 'TR007',
        detail = jsonb_build_object('path', 'free_episodes', 'code', 'minimum', 'minimum', v_free);
    end if;
  end if;
  return new;
end $$;
create trigger guard_details before update of rating, rating_floor, ai_made, free_episodes on app.dramas
  for each row execute function app.guard_details();
-- An episode rated above its drama lifts the drama as it goes out, in the same transaction, with its reasons.
create function app.lift_rating() returns trigger language plpgsql set search_path = '' as $$
begin
  if old.published_at is not null and session_user = 'app_user' and app.rating_rank(new.rating) < app.rating_rank(old.rating) then
    raise exception 'the rating only rises' using errcode = 'TR006', detail = jsonb_build_object('path', 'rating', 'code', 'final');
  end if;
  update app.dramas d set rating = new.rating, descriptors = array(select distinct unnest(d.descriptors || new.descriptors) order by 1)
    where d.id = new.drama_id and new.state = 'published' and app.rating_rank(d.rating) < app.rating_rank(new.rating);
  return null;
end $$;
create trigger lift_rating after update of state, rating on app.episodes for each row
  when (new.rating is not null or old.rating is not null) execute function app.lift_rating();

-- If-Match compares revision, so every change an owner can see raises it, whoever makes it.
create function app.raise_revision() returns trigger language plpgsql set search_path = '' as $$
begin
  new.revision := old.revision + 1;
  new.updated_at := now();
  return new;
end $$;
create trigger raise_revision before update of title, synopsis, language, genres, rating, descriptors, ai_made, free_episodes, completed, state, release_at,
  planned_episodes, listed, next_drama_id, rating_floor on app.dramas for each row execute function app.raise_revision();
create trigger raise_revision before update of number, season, title, synopsis, rating, descriptors, state, release_at
  on app.episodes for each row execute function app.raise_revision();
