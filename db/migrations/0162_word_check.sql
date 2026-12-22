-- VD-223 · What a creator writes passes one word check before anyone else reads it, and a pass belongs to the exact words.
-- The API sends a text with its normal form (packages/policy/src/words). This file holds the lists, decides and keeps the answer.

-- The languages whose words a native reader has signed. A text in any other waits for a person. Hindi and English open first (ruling 49).
create table app.open_languages (
  language  text primary key check (language in ('hi', 'en', 'bn', 'te', 'mr', 'ta', 'ur', 'gu', 'kn', 'or', 'ml', 'pa', 'as', 'bho')),
  reader    text not null check (char_length(reader) between 2 and 80),
  signed_on date not null
);
insert into app.open_languages values ('hi', 'ruling 49', date '2026-12-22'), ('en', 'ruling 49', date '2026-12-22');
-- Words of one language, beside the platform's list (0032), which holds in every language. word: words of their own, in normal form.
-- part: also inside a longer word. typed: in this very spelling alone, where the normal form is a harmless word too (चूत and छूट).
create table app.language_words (
  language text not null check (language in ('hi', 'en', 'bn', 'te', 'mr', 'ta', 'ur', 'gu', 'kn', 'or', 'ml', 'pa', 'as', 'bho')),
  how      text not null check (how in ('word', 'part', 'typed')),
  category text not null check (category in ('abuse', 'threat', 'sexual', 'spam', 'child')),
  word     text not null check (char_length(word) between 2 and 80),
  primary key (language, how, word)
);
insert into app.language_words select language, how, category, word from (values
  ('hi', 'part', 'abuse', 'madarchod|madarachod|henchod|bahanchod|bahanachod|betichod|bhosdi|bhosadi|chutiya'),
  ('hi', 'word', 'abuse', 'madar chod|bhosad|bhosda|chutiye|chutiyon|chodu|gandu|gand|gandfad|gandafad|lauda|laude|laudi|loda|lode|lavda|lavde|lodu|jhatu|jhantu|jhant|bhadva|bhadve'),
  ('hi', 'word', 'abuse', 'bhadava|bhadave|chinal|randi|randiyon|randibaz|randibaj|randikhana|rand ki aulad|harami|haramiyon|haramzada|haramzade|haramzadi|haramajada|haramajade|haramajadi'),
  ('hi', 'word', 'abuse', 'haramkhor|haramakhor|haram khor|kamina|kamine|kaminey|kutiya|kuti kamini|kute ki aulad|suar ki aulad|veshya ki aulad|chutad|katua|katue|bhimta|bhimte|mkc|tmkc'),
  ('hi', 'word', 'abuse', 'bsdk|bkl|ma chuda|man chuda|madarjat'),
  ('hi', 'typed', 'abuse', 'चूत|चूतिया|लंड|लण्ड|लंडखोर|रांड|राँड|कमीनी|झाट|झांट|झाँट|लौड़ा|लौड़े|लौड़ी|चोद|choot|lund|raand|jhaat|jhaant|maa chod|bhen chod|behen chod|bahan chod|beti chod'),
  ('hi', 'typed', 'abuse', 'chod daala|chod diya|maa ki chut|bahan ki chut|behen ki chut|teri chut|chut mari|chut ka|chutmarike|nigger|nigga'),
  ('hi', 'typed', 'sexual', 'चुदाई|चुदवाने|चुदवा|चुदी|चुदक्कड़|चोदने|चोदना|चोदी|चोदा|chudai|chudaai|chudayi|chudwa|chudwane|chudi hui|chudakkad|सेक्स|सेक्सी'),
  ('hi', 'word', 'sexual', 'nangi ladki|nangi ladaki|nangi ladkiyan|nangi foto|nangi tasvir|nangi tasviren|nangi video|nangi aurat|nangi bhabhi|nanga nach|blue film|blu film|bf video'),
  ('hi', 'word', 'sexual', 'hot bhabhi|garam bhabhi|suhagrat video'),
  ('hi', 'word', 'threat', 'jan se mar dunga|jan se mar denge|tezab fenk dunga|tejab fenk dunga|tezab fek dunga|acid fenk dunga|rape kar dunga'),
  ('hi', 'typed', 'spam', 'सट्टा'),
  ('hi', 'word', 'spam', 'sata king|sata matka|sata number|matka tips|paise kamao|cash jito|tin pati cash|rumy cash|vhatsap karo|telegram join'),
  ('en', 'part', 'abuse', 'fuck|cocksuck|ashole|dickhead|bulshit'),
  ('en', 'part', 'sexual', 'sexy|pornhub|pornstar|xvideo|sexvideo|sexstory|onlyfans'),
  ('en', 'word', 'abuse', 'mother fucker|cock sucker|son of a bitch|bitch|bitches|slut|sluts|vhore|vhores|cunt|bastard|bastards|shit|retard|fagot|suck my dick|big dick'),
  ('en', 'word', 'sexual', 'sex|porn|porno|porns|pusy|pusies|bubs|tits|nude|nudes|naked girls|naked girl|naked video|blovjob|handjob|gangbang|thrisome|creampie|cumshot|dipthroat|dildo|milf'),
  ('en', 'word', 'sexual', 'horny|orgy|bdsm|escort service|cal girl|cal girls|erotic|erotica|hukup|hot girls near you|rape video'),
  ('en', 'typed', 'sexual', 'xxx'),
  ('en', 'word', 'threat', 'kil you|kil yourself|acid atack|rape you'),
  ('en', 'word', 'spam', 'earn money online|earn money fast|earn money from home|make money fast|online casino|casino bonus|casino jackpot|beting tips|beting id|ixbet|double your money'),
  ('en', 'word', 'spam', 'instant loan|loan aproved|fri folovers|fri ifone|fri recharge|join my telegram|get rich quick|crypto doubling'),
  ('en', 'word', 'child', 'children|schulgirl|schulgirls|underage|tin girl|tin girls|minor girl')
) as t (language, how, category, list), unnest(string_to_array(list, '|')) as word;

-- One row: the edition of both lists that is in force, and the last one that every public text was read with.
create table app.word_state (
  one     boolean primary key default true check (one),
  edition integer not null default 1,
  read    integer not null default 0
);
insert into app.word_state default values;
create function app.words_edition() returns integer language sql stable security definer set search_path = '' as $$ select edition from app.word_state $$;
create function app.words_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin update app.word_state set edition = edition + 1; return null; end $$;
create trigger words_changed after insert or update or delete on app.language_words for each statement execute function app.words_changed();
create trigger words_changed after insert or delete on app.open_languages for each statement execute function app.words_changed();
create trigger words_added   after insert on app.words for each row when (new.owner_id is null) execute function app.words_changed();
create trigger words_taken   after delete on app.words for each row when (old.owner_id is null) execute function app.words_changed();

-- What the check said about one text at one place. A pass is remembered, so the same words again need no new check. wanted: what the owner
-- wants to stand here and nobody else reads yet; only such a row keeps its words, the text of a pass is where it belongs.
create table app.text_checks (
  target_id   uuid not null,
  target_kind text not null check (target_kind in ('drama', 'episode', 'channel')),
  field       text not null check (field in ('title', 'synopsis', 'name', 'bio', 'handle', 'names')),
  sha256      text not null check (sha256 ~ '^[0-9a-f]{64}$'),             -- app.text_sum()
  owner_id    uuid not null references app.accounts (id),
  language    text,                                                        -- the drama's; a channel has none
  body        text,
  verdict     text not null check (verdict in ('pass', 'review', 'block')),
  reason      text check (reason in ('CHILD', 'WORD', 'LINK', 'NUMBER', 'UPI', 'LANGUAGE', 'PERSON')),
  hits        text[] not null default '{}',                                -- the words of the lists that were found
  wanted      boolean not null,
  edition     integer not null,                                            -- the lists it was read with
  staff_id    uuid references app.accounts (id),
  checked_at  timestamptz not null default now(),
  decided_at  timestamptz,
  primary key (target_id, field, sha256),
  check ((verdict = 'pass') = (reason is null)),
  check (wanted = (body is not null)),
  check (not wanted or verdict <> 'pass')
);
create index text_checks_owner_idx on app.text_checks (owner_id);
create index text_checks_staff_idx on app.text_checks (staff_id);
create index text_checks_open_idx on app.text_checks (checked_at) where wanted and verdict = 'review';

create function app.text_sum(p_language text, p_text text) returns text language sql stable parallel safe set search_path = '' as $$
  select encode(sha256(convert_to(coalesce(p_language, '') || E'\n' || p_text, 'UTF8')), 'hex') $$;
create function app.text_passed(p_id uuid, p_field text, p_language text, p_text text) returns boolean language sql stable set search_path = '' as $$
  select p_text = '' or exists (select from app.text_checks c where c.target_id = p_id and c.field = p_field and c.sha256 = app.text_sum(p_language, p_text)
    and c.verdict = 'pass') $$;
-- Every text of a creator that others may read. shown: public now. planned: goes out by itself. gates: its pass is asked first; the other
-- names of a drama are held row by row, and a handle is refused where it is written.
create view app.texts with (security_invoker = true) as
  select 'channel' as kind, c.id, c.owner_id, null::uuid as drama_id, null::integer as number, null::text as language, true as shown, false as planned, true as gates, f.field, f.body
    from app.channels c cross join lateral (values ('name', c.name), ('bio', c.bio)) f (field, body)
  union all select 'channel', c.id, c.owner_id, null, null, null, true, false, false, 'handle', h.handle from app.handles h join app.channels c on c.id = h.channel_id where h.current
  union all select 'drama', d.id, d.owner_id, d.id, null, d.language, d.state = 'published', d.state = 'scheduled', true, f.field, f.body
    from app.dramas d cross join lateral (values ('title', d.title), ('synopsis', d.synopsis)) f (field, body)
  union all select 'drama', d.id, d.owner_id, d.id, null, n.language, d.state = 'published' and not n.held, false, false, 'names', n.name
    from app.search_names n join app.dramas d on d.id = n.drama_id
  union all select 'episode', e.id, e.owner_id, e.drama_id, e.number, d.language, e.state = 'published', e.state = 'scheduled', true, f.field, f.body
    from app.episodes e join app.dramas d on d.id = e.drama_id cross join lateral (values ('title', e.title), ('synopsis', e.synopsis)) f (field, body);

-- p is one reading: plain, typed, sign and languages. The words of Hindi and English count in every language. A word of category child
-- holds nothing by itself; beside a sexual one it is the gravest of all (0032).
create function app.text_hits(p jsonb) returns table (category text, word text) language sql stable security definer set search_path = '' as $$
  with found as materialized (
    select w.category, w.word from app.words w where w.owner_id is null and position(' ' || w.word || ' ' in p ->> 'plain') > 0
    union select l.category, l.word from app.language_words l where (l.language in ('hi', 'en') or p -> 'languages' ? l.language)
      and case l.how when 'part' then position(l.word in p ->> 'plain') when 'word' then position(' ' || l.word || ' ' in p ->> 'plain')
        else position(' ' || l.word || ' ' in p ->> 'typed') end > 0
  )
  select case when f.category = 'sexual' and exists (select from found c where c.category = 'child') then 'child' else f.category end, f.word
    from found f where f.category <> 'child' $$;
create function app.text_reason(p jsonb) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select case when bool_or(h.category = 'child') then 'CHILD' when count(*) > 0 then 'WORD' end from app.text_hits(p) h), p ->> 'sign',
    case when exists (select from jsonb_array_elements_text(p -> 'languages') l where not exists (select from app.open_languages o where o.language = l)) then 'LANGUAGE' end) $$;

-- Reads one text, {kind, id, field, text and its reading}, and keeps the answer. What a person decided stands, and so does a pass under these lists.
create function app.keep_text(p_owner uuid, p_language text, t jsonb) returns app.text_checks language plpgsql set search_path = '' as $$
declare
  v app.text_checks; v_id uuid := (t ->> 'id')::uuid; v_field text := t ->> 'field'; v_text text := t ->> 'text';
  v_sum text := app.text_sum(p_language, v_text); v_edition integer := app.words_edition(); v_reason text;
begin
  update app.text_checks c set wanted = false, body = null where c.target_id = v_id and c.field = v_field and c.wanted and c.sha256 <> v_sum;
  if v_text = '' then return null; end if;
  select * into v from app.text_checks c where c.target_id = v_id and c.field = v_field and c.sha256 = v_sum;
  if v.staff_id is null and (v.edition is distinct from v_edition or v.verdict <> 'pass') then
    v_reason := app.text_reason(t);
    insert into app.text_checks as c (target_id, target_kind, field, sha256, owner_id, language, body, verdict, reason, hits, wanted, edition)
      values (v_id, t ->> 'kind', v_field, v_sum, p_owner, p_language, case when v_reason is not null then v_text end, case when v_reason is null then 'pass' else 'review' end, v_reason,
        array(select h.word from app.text_hits(t) h order by 1), v_reason is not null, v_edition)
      on conflict (target_id, field, sha256) do update set (body, verdict, reason, hits, wanted, edition, checked_at)
        = (excluded.body, excluded.verdict, excluded.reason, excluded.hits, excluded.wanted, excluded.edition, now()) returning * into v;
  elsif v.verdict <> 'pass' then
    update app.text_checks c set wanted = true, body = v_text where c.target_id = v_id and c.field = v_field and c.sha256 = v_sum;
  end if;
  return v;
end $$;
-- The creator's own texts. Answers those that did not pass.
create function app.check_texts(p_language text, p jsonb) returns table (id uuid, field text) language plpgsql security definer set search_path = '' as $$
declare t jsonb; v app.text_checks; v_me uuid := app.me();
begin
  for t in select * from jsonb_array_elements(p) loop
    if v_me is null or app.owner_of(t ->> 'kind', (t ->> 'id')::uuid) is distinct from v_me then raise exception 'not their own' using errcode = 'TS001'; end if;
    v := app.keep_text(v_me, p_language, t);
    if v.verdict <> 'pass' then id := v.target_id; field := v.field; return next; end if;
  end loop;
end $$;

-- A person's word on the exact text they read: pass, block, stale (another text stands there now, or it was decided) or self.
create function app.decide_text(p_target uuid, p_field text, p_sha256 text, p_verdict text, p_staff uuid) returns text language plpgsql set search_path = '' as $$
declare v app.text_checks;
begin
  if p_verdict is null or p_verdict not in ('pass', 'block') then raise exception 'the verdict is pass or block' using errcode = '22023'; end if;
  select * into v from app.text_checks c where c.target_id = p_target and c.field = p_field and c.sha256 = p_sha256 for update;
  if v.wanted is distinct from true or v.verdict <> 'review' then return 'stale'; end if;
  if v.owner_id = p_staff then return 'self'; end if;
  update app.text_checks c set (verdict, reason, wanted, body, staff_id, decided_at) = (select p_verdict, case when b then 'PERSON' end, b, case when b then v.body end, p_staff, now()
    from (select p_verdict = 'block') x (b)) where c.target_id = p_target and c.field = p_field and c.sha256 = p_sha256;
  insert into app.audit_log (actor_kind, actor_ref, action, subject, detail)
    values ('operator', p_staff::text, 'text.decided', p_target::text, jsonb_build_object('field', p_field, 'verdict', p_verdict, 'sha256', p_sha256));
  if p_verdict = 'pass' then                                                -- in public the old words stood until now
    execute format('update app.%I set %I = $1 where id = $2 and %2$I <> $1', v.target_kind || 's', v.field) using v.body, p_target;
  end if;
  return p_verdict;
end $$;

-- After a change of the lists the worker reads everything again, in the order of the ids; the texts of one id come together.
create function app.live_texts(p_after uuid) returns setof app.texts language sql stable security definer set search_path = '' as $$
  select * from app.texts t where t.id > p_after and (t.shown or t.planned) and t.body <> '' order by t.id fetch first 300 rows with ties $$;
-- What is planned is read as if it were new. What is public stays, and a word that was not known in it goes to the one list of cases.
-- Answers how many cases that made.
create function app.reread_texts(p jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare t jsonb; v_sum text; v_known text[]; v_category text; v_cases integer := 0;
begin
  for t in select * from jsonb_array_elements(p) loop
    if not (t ->> 'shown')::boolean then
      perform app.keep_text((t ->> 'owner_id')::uuid, t ->> 'language', t);
    else
      v_sum := app.text_sum(t ->> 'language', t ->> 'text');
      insert into app.text_checks (target_id, target_kind, field, sha256, owner_id, language, verdict, wanted, edition)
        values ((t ->> 'id')::uuid, t ->> 'kind', t ->> 'field', v_sum, (t ->> 'owner_id')::uuid, t ->> 'language', 'pass', false, 0) on conflict do nothing;
      select c.hits into v_known from app.text_checks c where c.target_id = (t ->> 'id')::uuid and c.field = t ->> 'field' and c.sha256 = v_sum;
      select case min(array_position(array['child', 'sexual', 'threat', 'abuse', 'spam'], h.category)) when 1 then 'child_safety' when 2 then 'nudity' when 3 then 'violence'
        when 4 then 'harassment' when 5 then 'spam' end into v_category from app.text_hits(t) h where h.word <> all (v_known);
      if v_category is not null then perform app.join_case(t ->> 'kind', (t ->> 'id')::uuid, app.clock(v_category)); v_cases := v_cases + 1; end if;
      update app.text_checks c set edition = app.words_edition(), hits = array(select h.word from app.text_hits(t) h order by 1)
        where c.target_id = (t ->> 'id')::uuid and c.field = t ->> 'field' and c.sha256 = v_sum;
    end if;
  end loop;
  return v_cases;
end $$;
-- The end of that round. A name that was held is judged anew: its language may have a list now.
create function app.reread_done(p_edition integer) returns void language sql security definer set search_path = '' as $$
  update app.search_names set plain = plain where held;
  update app.word_state set read = p_edition where read < p_edition $$;

-- Nothing goes out, and nothing public changes, before its words have passed: whatever code asks, the app's own login included. Staff who give
-- something back act through functions of their own and are not the creator. The release round passes over what is still held.
create function app.drama_held(d app.dramas) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('path', x.path, 'code', 'held') order by x.place) from (
    select 1, 'cover' where d.published_at is null and d.cover_id is null and exists (select from app.media_assets m where m.drama_id = d.id and m.kind = 'cover'
      and m.state in ('queued', 'processing', 'review', 'rejected'))
    union all select 2, 'title' where not app.text_passed(d.id, 'title', d.language, d.title)
    union all select 3, 'synopsis' where not app.text_passed(d.id, 'synopsis', d.language, d.synopsis)) x (place, path) $$;
create function app.episode_held(e app.episodes) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_agg(jsonb_build_object('path', format('episodes.%s.%s', e.number, f.field), 'code', 'held') order by f.field desc)
    from app.dramas d, (values ('title', e.title), ('synopsis', e.synopsis)) f (field, body)
    where d.id = e.drama_id and not app.text_passed(e.id, f.field, d.language, f.body) $$;
create function app.refuse_held(p_held jsonb) returns boolean language plpgsql set search_path = '' as $$
begin
  if p_held is null then return false; end if;
  if session_user = 'app_worker' then return true; end if;
  raise exception 'the check has not passed' using errcode = 'TR162', detail = p_held::text;
end $$;
create function app.guard_checks() returns trigger language plpgsql set search_path = '' as $$
declare v_held jsonb;
begin
  select jsonb_agg(h) into v_held from jsonb_array_elements(app.drama_held(new)) h where new.state <> old.state or new.language <> old.language
    or h ->> 'path' = 'title' and new.title <> old.title or h ->> 'path' = 'synopsis' and new.synopsis <> old.synopsis;
  if new.language <> old.language and exists (select from app.episodes e where e.drama_id = new.id and e.state = 'published'
      and not (app.text_passed(e.id, 'title', new.language, e.title) and app.text_passed(e.id, 'synopsis', new.language, e.synopsis))) then
    v_held := coalesce(v_held, '[]') || '[{"path": "language", "code": "held"}]';
  end if;
  return case when not app.refuse_held(v_held) then new end;
end $$;
create trigger guard_checks before update of state, title, synopsis, language on app.dramas for each row
  when (new.state = 'published' and (current_user = 'app_user' or session_user = 'app_worker' and old.state = 'scheduled')) execute function app.guard_checks();
create function app.guard_slot_checks() returns trigger language plpgsql set search_path = '' as $$
declare v_held jsonb;
begin
  select jsonb_agg(h) into v_held from jsonb_array_elements(app.episode_held(new)) h where new.state <> old.state
    or h ->> 'path' like '%.title' and new.title <> old.title or h ->> 'path' like '%.synopsis' and new.synopsis <> old.synopsis;
  return case when not app.refuse_held(v_held) then new end;
end $$;
create trigger guard_checks before update of state, title, synopsis on app.episodes for each row
  when (new.state = 'published' and (current_user = 'app_user' or session_user = 'app_worker' and old.state = 'scheduled')) execute function app.guard_slot_checks();
-- A channel is public from its first moment and has no id before it: the end of the transaction asks.
create function app.guard_channel() returns trigger language plpgsql set search_path = '' as $$
begin
  perform app.refuse_held(jsonb_agg(jsonb_build_object('path', t.field, 'code', 'held') order by t.field desc)) from app.texts t
    where t.kind = 'channel' and t.id = new.id and t.gates and not app.text_passed(t.id, t.field, null, t.body);
  return null;
end $$;
create constraint trigger guard_checks after insert or update of name, bio on app.channels deferrable initially deferred for each row
  when (current_user = 'app_user') execute function app.guard_channel();

create function app.forget_texts() returns trigger language plpgsql security definer set search_path = '' as $$
begin delete from app.text_checks c where c.target_id = old.id; return null; end $$;
create trigger forget_texts after delete on app.dramas for each row execute function app.forget_texts();
create trigger forget_texts after delete on app.episodes for each row execute function app.forget_texts();
-- The other names of a drama (0043) are read with the same lists; one in a language without a list stays held until there is one.
alter table app.search_names add column reading jsonb not null default '{}';  -- what the API read of the name, beside plain
grant insert (reading) on app.search_names to app_user;
create policy names_judged on app.search_names for update to owner_migrator using (session_user = 'app_worker') with check (session_user = 'app_worker');
create or replace function app.judge_name() returns trigger language plpgsql set search_path = '' as $$
begin new.held := app.text_reason(new.reading || jsonb_build_object('plain', new.plain)) is not null; return new; end $$;

alter table app.open_languages enable row level security; alter table app.open_languages force row level security;
alter table app.language_words enable row level security; alter table app.language_words force row level security;
alter table app.word_state     enable row level security; alter table app.word_state     force row level security;
alter table app.text_checks    enable row level security; alter table app.text_checks    force row level security;
create policy open_languages_worker  on app.open_languages for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy open_languages_program on app.open_languages for select to owner_migrator using ((select app.by_program()));
create policy language_words_worker  on app.language_words for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy language_words_program on app.language_words for select to owner_migrator using ((select app.by_program()));
create policy words_judged           on app.words          for select to owner_migrator using ((select app.by_program()));
create policy word_state_worker      on app.word_state     for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy word_state_program     on app.word_state     for all to owner_migrator using (session_user in ('app_user', 'app_worker', 'owner_migrator'))
  with check (session_user in ('app_user', 'app_worker', 'owner_migrator'));
create policy text_checks_owner      on app.text_checks    for select to app_user using (owner_id = (select app.me()));
create policy text_checks_worker     on app.text_checks    for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy text_checks_erase      on app.text_checks    for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
grant select, insert, delete on app.open_languages, app.language_words to app_worker;
grant select on app.word_state to app_worker;
grant select (target_id, field, sha256, owner_id, body, verdict, reason, wanted, edition, staff_id) on app.text_checks to app_user;
grant select, update on app.text_checks to app_worker;
grant select on app.texts to app_user;
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, why) values ('text_checks', 'owner_id = $1', 0, 'what the word check said; the words themselves are with their drama or channel');
alter table app.data_map force row level security;

revoke all on function app.words_edition(), app.words_changed(), app.text_sum(text, text), app.text_passed(uuid, text, text, text), app.text_hits(jsonb), app.text_reason(jsonb),
  app.keep_text(uuid, text, jsonb), app.check_texts(text, jsonb), app.decide_text(uuid, text, text, text, uuid), app.live_texts(uuid), app.reread_texts(jsonb), app.reread_done(integer),
  app.drama_held(app.dramas), app.episode_held(app.episodes), app.refuse_held(jsonb), app.guard_checks(), app.guard_slot_checks(), app.guard_channel(), app.forget_texts() from public;
grant execute on function app.words_edition(), app.text_sum(text, text), app.text_passed(uuid, text, text, text), app.text_reason(jsonb), app.drama_held(app.dramas),
  app.episode_held(app.episodes), app.refuse_held(jsonb) to app_user, app_worker;
grant execute on function app.check_texts(text, jsonb) to app_user;
grant execute on function app.decide_text(uuid, text, text, text, uuid), app.live_texts(uuid), app.reread_texts(jsonb), app.reread_done(integer), app.text_hits(jsonb) to app_worker;
