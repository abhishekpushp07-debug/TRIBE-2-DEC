-- VD-714 · A name that copies a protected one waits for a person, and the verified mark comes from two people of the staff.

-- What a name says, whatever its letters: the Roman key of the search (0043) in one piece, without the words that only claim to be
-- the real one, and without what people swap to pass: digits for letters, dots, a capital I for l, s and z, o and a, e and i.
create function app.name_sound(p_name text) returns text language plpgsql stable parallel safe set search_path = '' as $$
declare
  v text collate pg_catalog.pg_c_utf8 := regexp_replace(translate(normalize(p_name, NFKD), '@$', 'as'), '(?<=[a-z])I|I(?=[aeou])', 'l', 'g');
  -- In key form. An empty one goes; the others are spelled as the same word in Hindi letters.
  v_words constant jsonb := '{"afisyal": "", "apisyal": "", "verified": "", "verifed": "", "ryal": "", "asli": "", "da": "", "original": "",
    "orijinal": "", "canel": "", "cenal": "", "cyanel": "", "akont": "", "page": "", "pej": "", "tm": "", "tim": "", "suport": "", "saport": "",
    "help": "", "originals": "orijinals", "tv": "tivi", "tibi": "tivi", "pikture": "pikcar", "piktures": "pikcars", "talkies": "toki",
    "talkis": "toki", "series": "siri", "movies": "muvi", "digital": "dijital"}';
begin
  v := app.search_sound(v, app.search_rule(), 20);                         -- tidied, and look-alike letters of other alphabets turned into ours
  v := replace(replace(v, 'ওय', 'ভ'), 'ঁ', 'ন');
  v := translate(v, 'اآبپتٹثجچحخدڈذرڑزژسشصضطظعغفقکگلمنںوہھیے', 'aabpttsjchkddjrrjjsssjtjagfkkglmnnvhhie');  -- Urdu, whose short vowels are not written
  v := regexp_replace(v, '(?<=\m\w) (?=\w\M)', '', 'g');                   -- S.I.T.A.R.A
  v := regexp_replace(v, '(?<=[^\W\d]{3})\d+\M', '', 'g');                 -- films1
  select string_agg(case when w ~ '\d' and w ~ '\D' then translate(regexp_replace(w, '(?<=[aeiou])1|\m1(?=[aeiou])', 'l', 'g'), '013457', 'oieast') else w end, ' ' order by n)
    into v from regexp_split_to_table(v, ' ') with ordinality as t (w, n);
  v := regexp_replace(regexp_replace(v, 'z\M', 's', 'g'), 'tion(?=s?\M)', 'shan', 'g');
  v := replace(replace(app.search_key(v), 'ofisyal', ' '), 'rn', 'm');
  select string_agg(regexp_replace(coalesce(v_words ->> w, w), '(?<=[a-z]{3})so?$|(?<=[a-z]{2}i)j$', ''), '' order by n)  -- one film or many
    into v from regexp_split_to_table(v, ' ') with ordinality as t (w, n);
  return translate(v, 'oe', 'ai');
end $$;
-- Its consonants, those that sound alike as one. An index finds names by it; null for a name that says nothing, as one of signs does.
create function app.name_look(p_sound text) returns text language sql immutable parallel safe set search_path = '' as $$
  select coalesce(nullif(translate(p_sound, 'gdbvfjcaiuhy0123456789', 'ktpppss'), ''), nullif(p_sound, '')) $$;
-- Of two names with one look: whether so few letters differ that people take one for the other. A short name has less to spare.
create function app.name_near(a text, b text) returns boolean language sql immutable parallel safe set search_path = '' as $$
  select public.levenshtein(a, b) <= greatest(length(a), length(b)) / case when length(app.name_look(a)) > 4 then 3 else 5 end $$;

-- Ticks and badges are refused in a name, so the mark is never written, only given. VD-714.03 for the letters of a name.
alter table app.channels
  add column sound    text not null default '',
  add column look     text,
  add column verified boolean not null default false,
  add constraint channels_signs check (name !~ '[\u221a\u237b\u24cb\u24e5\u2611\u2705\u2713\u2714\u272a\U0001f396\U0001f3c5\U0001f4a0\U0001f4db\U0001f530\U0001f535-\U0001f539\U0001f5f8\U0001f5f9\U0001f6e1\U0001f947-\U0001f949]');
alter table app.channels no force row level security;
update app.channels set sound = app.name_sound(name);
update app.channels set look = app.name_look(sound);
alter table app.channels force row level security;
create index channels_look_idx on app.channels (look);

-- The names that nobody else may take: those that staff entered, and that of each verified channel. Why one is here stands in the staff log.
create table app.protected_names (
  id         uuid primary key default uuidv7(),
  name       text not null check (char_length(name) between 1 and 60),
  sound      text not null,
  look       text not null,
  channel_id uuid references app.channels (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique nulls not distinct (sound, channel_id)
);
create index protected_names_look_idx on app.protected_names (look);
create index protected_names_channel_idx on app.protected_names (channel_id);
insert into app.protected_names (name, sound, look) select n, app.name_sound(n), app.name_look(app.name_sound(n)) from (values ('Tribe')) as t (n);

-- A name that waits for a person, and what the person said. twin_id: the name it is like, which only staff read.
create table app.name_checks (
  id         uuid primary key default uuidv7(),
  channel_id uuid not null references app.channels (id) on delete cascade deferrable initially deferred, -- the check of a new channel comes first
  name       text not null,
  sound      text not null,
  twin_id    uuid not null references app.protected_names (id) on delete cascade,
  live       boolean not null default false,                               -- the channel had this name before the other one was protected
  due_at     timestamptz not null default now() + interval '24 hours',
  words      text check (char_length(words) between 1 and 1000),           -- what the channel says to it
  allowed    boolean,
  decided_by uuid,
  first_by   uuid,                                                         -- who refused it before the appeal
  created_at timestamptz not null default now(),
  check ((allowed is null) = (decided_by is null) and decided_by <> first_by),
  unique (channel_id, sound)
);
create index name_checks_twin_idx on app.name_checks (twin_id);
create index name_checks_open_idx on app.name_checks (due_at) where allowed is null;

-- A channel that waits for its mark: one person has seen the papers, a second one gives it. Nobody (null) after a verified channel took a new name.
create table app.mark_asks (
  channel_id uuid primary key references app.channels (id) on delete cascade,
  asked_by   uuid,
  asked_at   timestamptz not null default now()
);
do $$ declare t text; begin
  foreach t in array array['protected_names', 'name_checks', 'mark_asks'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('alter table app.%I force row level security', t);
    execute format('create policy %I on app.%I for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()))', t || '_erase', t);
    execute format('create policy %I on app.%I for select to app_worker using ((select app.worker_id()) is not null)', t || '_worker', t);
  end loop;
end $$;
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, sets, why, label, takes) values
  ('name_checks', 'channel_id in (select c.id from app.channels c where c.owner_id = $1)', 0, null, 'names that waited for a person', 'Names asked for / माँगे गए नाम', 'name, words, allowed, created_at'),
  ('protected_names', 'channel_id in (select c.id from app.channels c where c.owner_id = $1)', 0, null, 'the name of a verified channel', null, null),
  ('mark_asks', 'channel_id in (select c.id from app.channels c where c.owner_id = $1)', 0, null, 'waits for the verified mark', null, null);
alter table app.data_map force row level security;

-- The protected name that this one is like, or null. A person's yes to a channel holds for that name.
create function app.name_twin(p_channel uuid, p_sound text) returns uuid language sql stable set search_path = '' as $$
  select p.id from app.protected_names p
   where p.look = app.name_look(p_sound) and app.name_near(p.sound, p_sound) and p.channel_id is distinct from p_channel
     and not exists (select from app.name_checks n where n.channel_id = p_channel and n.sound = p_sound and n.allowed)
   order by p.created_at limit 1 $$;
-- The name a channel has now after it asked for another one: that one, or the old one until a person has looked. A rename and a new
-- protected name of one look wait for each other, so one of them sees the other.
create function app.wish_name(p_channel uuid, p_wish text, p_now text) returns text language plpgsql set search_path = '' as $$
declare v_sound text := app.name_sound(p_wish); v_twin uuid;
begin
  perform pg_advisory_xact_lock_shared(hashtextextended(app.name_look(v_sound), 219));
  v_twin := app.name_twin(p_channel, v_sound);
  delete from app.name_checks n where n.channel_id = p_channel and n.allowed is null and not n.live and (v_twin is null or n.sound <> v_sound);
  if v_twin is null then return p_wish; end if;
  insert into app.name_checks as n (channel_id, name, sound, twin_id) values (p_channel, p_wish, v_sound, v_twin)
    on conflict (channel_id, sound) do update set name = excluded.name where n.allowed is null;
  if not found then raise exception 'a person refused this name' using errcode = 'TS004'; end if;
  return p_now;
end $$;
create function app.hold_name() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if session_user = 'app_user' then new.name := app.wish_name(new.id, new.name, coalesce(old.name, 'Channel')); end if;
  new.sound := app.name_sound(new.name);
  new.look := app.name_look(new.sound);
  if new.name <> old.name then                                             -- what two people looked at was the old name
    insert into app.mark_asks (channel_id) select new.id where old.verified on conflict do nothing;
    update app.mark_asks set asked_by = null, asked_at = now() where channel_id = new.id;
    new.verified := false;
  end if;
  return new;
end $$;
create trigger hold_name before insert on app.channels for each row execute function app.hold_name();
create trigger hold_name_change before update of name on app.channels for each row when (new.name <> old.name) execute function app.hold_name();
-- Our own name has its rule for handles already (0020), and "tribes" is an ordinary one there.
create function app.hold_handle() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if session_user = 'app_user' and exists (select from app.protected_names p
      where p.id = app.name_twin(new.channel_id, app.name_sound(new.handle)) and p.name <> 'Tribe') then
    raise exception 'this handle is not to be had' using errcode = 'check_violation', constraint = 'handles_reserved'; end if;
  return new;
end $$;
create trigger hold_handle before insert on app.handles for each row execute function app.hold_handle();

-- Protects a name and puts every channel that already has one like it on the staff's list. Nothing is hidden by this.
create function app.shield_name(p_name text, p_channel uuid) returns uuid language plpgsql set search_path = '' as $$
declare v_sound text := app.name_sound(p_name); v_look text := app.name_look(v_sound); v_id uuid;
begin
  if v_look is null then raise exception 'a name without letters' using errcode = 'TS011'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_look, 219));
  insert into app.protected_names (name, sound, look, channel_id) values (p_name, v_sound, v_look, p_channel)
    on conflict (sound, channel_id) do update set name = excluded.name returning id into v_id;
  insert into app.name_checks (channel_id, name, sound, twin_id, live)
    select c.id, c.name, c.sound, v_id, true from app.channels c
     where c.look = v_look and app.name_near(c.sound, v_sound) and c.id is distinct from p_channel and not c.verified
    on conflict (channel_id, sound) do nothing;
  return v_id;
end $$;
create function app.protect_name(p_name text, p_reason text) returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if not app.has_role('senior', 'admin') then raise exception 'not allowed' using errcode = 'TS003'; end if;
  v_id := app.shield_name(p_name, null);
  perform app.log_act('name.protect', null, v_id, p_reason);
  return v_id;
end $$;

-- The mark. The first person of the staff asks, another one gives, and either may take a wrong one off alone.
create function app.mark_channel(p_channel uuid, p_on boolean, p_reason text, out verified boolean, out waits boolean) language plpgsql security definer set search_path = '' as $$
declare c app.channels; v_asked uuid;
begin
  select * into c from app.channels x where x.id = p_channel and x.state = 'active' for update;
  if c.id is null then raise exception 'no such channel' using errcode = 'TS001'; end if;
  select a.asked_by into v_asked from app.mark_asks a where a.channel_id = c.id;
  if not app.has_role('reviewer', 'senior') or c.owner_id = app.me() or (p_on and v_asked = app.me()) then
    raise exception 'another person does this' using errcode = 'TS003'; end if;
  if c.verified = p_on then raise exception 'it is so already' using errcode = 'TS004'; end if;
  waits := p_on and v_asked is null;
  verified := p_on and not waits;
  if waits then
    insert into app.mark_asks (channel_id, asked_by) values (c.id, app.me()) on conflict (channel_id) do update set asked_by = excluded.asked_by, asked_at = now();
  else
    delete from app.mark_asks where channel_id = c.id;
    update app.channels x set verified = p_on where x.id = c.id;
    if p_on then perform app.shield_name(c.name, c.id); else delete from app.protected_names where channel_id = c.id; end if;
  end if;
  perform app.log_act(case when waits then 'mark.ask' when p_on then 'mark.give' else 'mark.take' end, null, c.id, p_reason);
end $$;
create function app.mark_desk() returns table (id uuid, handle text, name text, asked_at timestamptz, mine boolean) language sql stable security definer set search_path = '' as $$
  select c.id, h.handle, c.name, a.asked_at, coalesce(a.asked_by = app.me(), false) from app.mark_asks a join app.channels c on c.id = a.channel_id
    left join app.handles h on h.channel_id = c.id and h.current
   where app.has_role('reviewer', 'senior') and c.owner_id <> app.me() order by a.asked_at, c.id limit 100 $$;

-- The staff's list of names, without those a person may not judge, and the one answer to each.
create function app.name_desk() returns table (id uuid, channel_id uuid, handle text, name text, shown text, "like" text, live boolean, words text, again boolean, due_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, c.id, h.handle, n.name, c.name, p.name, n.live, n.words, n.first_by is not null, n.due_at
    from app.name_checks n join app.protected_names p on p.id = n.twin_id join app.channels c on c.id = n.channel_id
    left join app.handles h on h.channel_id = c.id and h.current
   where n.allowed is null and app.has_role('reviewer', 'senior') and c.owner_id <> app.me() and n.first_by is distinct from app.me()
   order by n.due_at, n.id limit 100 $$;
create function app.decide_name(p_id uuid, p_allow boolean, p_reason text) returns boolean language plpgsql security definer set search_path = '' as $$
declare n app.name_checks; v_owner uuid;
begin
  select c.owner_id into v_owner from app.channels c join app.name_checks x on x.channel_id = c.id where x.id = p_id for update of c; -- before its check, as a rename does
  select * into n from app.name_checks x where x.id = p_id for update;
  if n.id is null then raise exception 'no such name' using errcode = 'TS001'; end if;
  if not app.has_role('reviewer', 'senior') or app.me() in (v_owner, n.first_by) then raise exception 'another person does this' using errcode = 'TS003'; end if;
  if n.allowed is not null then raise exception 'it is decided' using errcode = 'TS004'; end if;
  update app.name_checks set allowed = p_allow, decided_by = app.me() where id = n.id;
  update app.channels c set name = case when p_allow then n.name else 'Channel' end, revision = c.revision + 1
   where c.id = n.channel_id and case when p_allow then c.name <> n.name else c.sound = n.sound end;
  perform app.log_act('name.decide', null, n.id, p_reason);
  return p_allow;
end $$;

-- What its creator reads about the last name that did not go in: when a person will have looked, and where to say something to it.
create function app.my_wish() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', n.name, 'state', case when n.allowed is null then 'waiting' else 'refused' end, 'due_at', n.due_at,
      'appeal', case when n.allowed is null or n.first_by is null then '/api/v1/me/channel/name/appeal' end)
    from app.name_checks n join app.channels c on c.id = n.channel_id where c.owner_id = app.me() and n.allowed is not true order by n.created_at desc limit 1 $$;
-- Words for the person who will look; after a no, another person looks once more.
create function app.appeal_name(p_words text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare n app.name_checks;
begin
  select x.* into n from app.name_checks x join app.channels c on c.id = x.channel_id where c.owner_id = app.me() and x.allowed is not true
   order by x.created_at desc limit 1 for update of x;
  if n.id is null then raise exception 'no name waits' using errcode = 'TS001'; end if;
  if n.allowed is false and n.first_by is not null then raise exception 'two people have looked' using errcode = 'TS004'; end if;
  update app.name_checks set words = p_words, allowed = null, first_by = coalesce(n.decided_by, n.first_by), decided_by = null,
    due_at = case when n.allowed is null then n.due_at else now() + interval '24 hours' end where id = n.id;
  return app.my_wish();
end $$;

drop trigger page_channel on app.channels;
create trigger page_channel after update on app.channels for each row
  when (((old.state = 'active' and not old.held) or (new.state = 'active' and not new.held))
    and (old.name, old.bio, old.state, old.held, old.verified) is distinct from (new.name, new.bio, new.state, new.held, new.verified))
  execute function app.page_channel();

revoke all on function app.name_sound(text), app.name_look(text), app.name_near(text, text), app.name_twin(uuid, text), app.wish_name(uuid, text, text), app.hold_name(),
  app.hold_handle(), app.shield_name(text, uuid), app.protect_name(text, text), app.mark_channel(uuid, boolean, text), app.mark_desk(), app.name_desk(),
  app.decide_name(uuid, boolean, text), app.my_wish(), app.appeal_name(text) from public;
grant execute on function app.protect_name(text, text), app.mark_channel(uuid, boolean, text), app.mark_desk(), app.name_desk(), app.decide_name(uuid, boolean, text),
  app.my_wish(), app.appeal_name(text) to app_user;
