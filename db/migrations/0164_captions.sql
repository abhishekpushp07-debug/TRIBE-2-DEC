-- VD-217 · Captions: one track for each language of an episode, and every version of it. The newest version's number is what two
-- people who save at once compare, and the key gives the next one to only one of them. A version without lines took the track away.
create table app.caption_versions (
  episode_id uuid not null references app.episodes (id) on delete cascade,
  language   text not null check (language in ('hi', 'en', 'bn', 'te', 'mr', 'ta', 'ur', 'gu', 'kn', 'or', 'ml', 'pa', 'as', 'bho')),
  version    integer not null check (version > 0),
  owner_id   uuid not null references app.accounts (id),                   -- whose drama it is
  made_by    uuid default app.me() references app.accounts (id),           -- null: a machine
  lines      jsonb check (jsonb_typeof(lines) = 'array'),                  -- [{start_ms, end_ms, text}], see readCaptions
  -- Nobody but the owner sees a version before the word check (0162) has read it. The worker alone writes what it found: held for a
  -- word, a link or a number, waiting for a language whose words no reader has signed (ruling 49). held_lines says in which lines.
  state      text not null default 'unchecked' check (state in ('unchecked', 'passed', 'held', 'waiting')),
  held_lines integer[] not null default '{}' check ((held_lines <> '{}') = (state in ('held', 'waiting'))),
  created_at timestamptz not null default now(),
  primary key (episode_id, language, version)
);
create index caption_versions_owner_idx on app.caption_versions (owner_id, created_at);
create index caption_versions_maker_idx on app.caption_versions (made_by);

-- What everybody may see of an episode: the newest version of each language that passed.
create function app.live_captions(p_episode uuid) returns table (language text, version integer, lines jsonb) language sql stable set search_path = '' as $$
  select n.language, n.version, n.lines from (
    select distinct on (v.language) v.language, v.version, v.lines from app.caption_versions v
      where v.episode_id = p_episode and (v.state = 'passed' or v.lines is null) order by v.language, v.version desc) n
    where n.lines is not null $$;
revoke all on function app.live_captions(uuid) from public;
grant execute on function app.live_captions(uuid) to app_user, app_worker;

-- The worker reads the words and lays the files beside the video: after every new version, when one is to be read again, and when
-- the episode gets a video.
create function app.captions_changed() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_episode uuid;
begin
  if tg_table_name = 'episodes' then v_episode := new.id; else v_episode := new.episode_id; end if;
  insert into app.outbox_events (topic, op_key, subject_id)
    select 'captions.changed', 'captions.changed:' || v_episode || ':' || pg_current_xact_id(), v_episode
      where exists (select from app.caption_versions v where v.episode_id = v_episode)
    on conflict (op_key) do nothing;
  return null;
end $$;
revoke all on function app.captions_changed() from public;
create policy outbox_captions_write on app.outbox_events for insert to owner_migrator with check (topic = 'captions.changed' and pg_trigger_depth() > 0);
create policy outbox_captions_once  on app.outbox_events for select to owner_migrator using (topic = 'captions.changed' and pg_trigger_depth() > 0);
create trigger captions_changed after insert on app.caption_versions for each row execute function app.captions_changed();
create trigger captions_unread  after update of state on app.caption_versions for each row when (new.state = 'unchecked') execute function app.captions_changed();
create trigger captions_changed after update of media_id on app.episodes for each row when (new.media_id is not null) execute function app.captions_changed();
-- After a change of the word lists what was held is read again, and so is what waited for a language that is open now.
create function app.captions_reread() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update app.caption_versions v set state = 'unchecked', held_lines = '{}'
    where v.state = 'held' or v.state = 'waiting' and exists (select from app.open_languages o where o.language = v.language);
  return null;
end $$;
revoke all on function app.captions_reread() from public;
create trigger captions_reread after update of edition on app.word_state for each row execute function app.captions_reread();
create index caption_versions_held_idx on app.caption_versions (language) where state in ('held', 'waiting');
-- The same doors as for a video (0036, 0038). In a pause a creator may still take captions away.
create trigger guard_pause before insert on app.caption_versions for each row
  when (session_user = 'app_user' and new.lines is not null) execute function app.guard_pause();
create trigger guard_rules before insert on app.caption_versions for each row
  when (session_user = 'app_user' and new.lines is not null) execute function app.guard_rules();

alter table app.caption_versions enable row level security; alter table app.caption_versions force row level security;
create policy caption_versions_owner on app.caption_versions for select to app_user using (owner_id = (select app.me()));
create policy caption_versions_add on app.caption_versions for insert to app_user with check (owner_id = (select app.me())
  and exists (select from app.episodes e where e.id = episode_id and e.owner_id = (select app.me()) and app.edits_drama(e.drama_id)));
create policy caption_versions_worker on app.caption_versions for all to app_worker
  using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
grant select, insert (episode_id, language, version, owner_id, lines) on app.caption_versions to app_user;
grant select, insert, update (state, held_lines) on app.caption_versions to app_worker;

create policy caption_versions_erase on app.caption_versions for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, why, label, takes) values ('caption_versions', 'owner_id = $1', 0,
  'the captions of the own dramas; who else mended one is an empty shell by then', 'Captions / कैप्शन', 'episode_id, language, version, lines, created_at');
alter table app.data_map force row level security;
