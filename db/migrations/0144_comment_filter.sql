-- VD-516 · The comment filter: how strict it is for each creator, copies by many hands, words hidden behind stars, in other words
-- or split by spaces, the platform's own list and who may change it, and what becomes of a comment that nobody looks at.
alter table app.comments drop constraint comments_reason_check, add constraint comments_reason_check
  check (reason in ('WORD', 'OWNER_WORD', 'LINK', 'NUMBER', 'REPEAT', 'BLOCKED', 'CHILD', 'ALL', 'UNCHECKED'));
alter table app.kept_comments drop constraint kept_comments_cause_check, add constraint kept_comments_cause_check
  check (cause in ('reported', 'removed', 'unseen'));
-- Sixty letters of one script are more in the normal form.
alter table app.words drop constraint words_category_check, drop constraint words_word_check, add constraint words_category_check
  check (category in ('abuse', 'threat', 'sexual', 'spam', 'child', 'mild', 'fine', 'own')), add constraint words_word_check check (char_length(word) between 1 and 1200);

-- VD-516.06: none, basic, strict or all, for every drama of a creator. No row is basic.
create table app.comment_levels (
  owner_id uuid primary key references app.accounts (id) on delete cascade,
  level    text not null check (level in ('none', 'basic', 'strict', 'all'))
);
alter table app.comment_levels enable row level security; alter table app.comment_levels force row level security;
create policy levels_owner on app.comment_levels for all to app_user using (owner_id = (select app.me())) with check (owner_id = (select app.me()));
create policy levels_worker on app.comment_levels for select to app_worker using ((select app.worker_id()) is not null);
create policy comment_levels_erase on app.comment_levels for all to owner_migrator using ((select app.by_program())) with check ((select app.by_program()));
grant select, insert, update on app.comment_levels to app_user;
grant select on app.comment_levels to app_worker;
alter table app.data_map no force row level security;
insert into app.data_map (relation, mine, days, why, label, takes)
  values ('comment_levels', 'owner_id = $1', 0, 'how strict their comment filter is', 'Comment filter / टिप्पणी फ़िल्टर', 'level');
alter table app.data_map force row level security;

-- The letters of a word without its spaces, once where two alike meet.
alter table app.words add column letters text not null generated always as (regexp_replace(replace(word, ' ', ''), '(.)\1+', '\1', 'g')) stored;

-- VD-516.02: what is wrong with a text, by the platform's list and the creator's. A word is found by itself, behind stars, and, from five
-- letters on, with spaces in it. "mild" words, and words inside other words, count only when the filter is strict. A phrase of the kind
-- "fine" is read past: "kami na" is no split "kamina".
drop function app.held_word(text, uuid);
create function app.held_word(p_plain text, p_owner uuid, p_strict boolean default false) returns text
  language plpgsql stable security definer set search_path = '' as $$
declare v_text text := p_plain; v_glued text; v_word text;
begin
  for v_word in select w.word from app.words w where w.owner_id is null and w.category = 'fine' loop
    v_text := replace(v_text, ' ' || v_word || ' ', ' / ');
  end loop;
  v_glued := replace(regexp_replace(v_text, '(\S) \1', '\1', 'g'), ' ', '');
  -- A star may stand for up to three letters: one Hindi sign is as many.
  return (with veiled as materialized (select regexp_replace(t, '\*+', '%', 'g') as shape, char_length(t) as signs, char_length(replace(t, '*', '')) as seen
      from string_to_table(v_text, ' ') t where position('*' in t) > 0 and char_length(t) between 3 and 80)
    select case when bool_or(w.category = 'child') and bool_or(w.category = 'sexual') then 'CHILD'
      when bool_or(w.owner_id is null and w.category <> 'child') then 'WORD' when bool_or(w.owner_id is not null) then 'OWNER_WORD' end
    from app.words w where (w.owner_id is null or w.owner_id = p_owner) and w.category <> 'fine' and (p_strict or w.category <> 'mild') and (
      position(' ' || w.word || ' ' in v_text) > 0
      or (char_length(w.letters) > 4 and position(w.letters in v_glued) > 0
        and (p_strict or v_text ~ (' ' || regexp_replace(w.letters, '(.)', '(\1 ?)+', 'g') || ' ')))
      or exists (select from veiled v where char_length(w.word) between v.seen and 3 * v.signs - 2 * v.seen and w.word like v.shape)));
end $$;

-- VD-516.04: the same words from one writer within a day, or from anybody for the fourth time. A short cheer ("Nice!") may repeat.
create index comments_copies_idx on app.comments (hashtextextended(plain, 0), created_at) where char_length(plain) >= 30;
create function app.said_before(c app.comments) returns boolean language plpgsql set search_path = '' as $$
begin
  if char_length(c.plain) >= 14 and exists (select from app.comments x where x.account_id = c.account_id and x.id <> c.id
    and x.plain = c.plain and x.created_at > now() - interval '1 day') then return true; end if;
  if least(char_length(c.body), char_length(c.plain)) < 30 then return false; end if;
  -- Of two that come at one moment neither sees the other, so the second is taken for a copy. The count reads what the lock let through.
  if not pg_try_advisory_xact_lock(hashtextextended(c.plain, 33)) then return true; end if;
  return 3 <= (select count(*) from (select from app.comments x where char_length(x.plain) >= 30
    and hashtextextended(x.plain, 0) = hashtextextended(c.plain, 0) and x.plain = c.plain and x.id <> c.id
    and x.created_at > now() - interval '1 day' limit 3) copies);
end $$;

-- Why a text waits, or null when it may show. LINK and NUMBER come with the row: the API reads those signs (policy/words). A filter that
-- fails holds the comment and loses none (VD-516.13). Nobody waits for himself: the creator's own words are held for what they say only.
create or replace function app.comment_reason(c app.comments) returns text language plpgsql volatile security definer set search_path = '' as $$
declare v_level text; v_other boolean := c.account_id <> c.owner_id;
begin
  v_level := coalesce((select l.level from app.comment_levels l where l.owner_id = c.owner_id), 'basic');
  return coalesce(app.held_word(c.plain, c.owner_id, v_level in ('strict', 'all')),
    case when c.reason in ('LINK', 'NUMBER') then c.reason end,
    case when v_other and v_level <> 'none' and app.said_before(c) then 'REPEAT' end,
    case when v_other and v_level = 'all' then 'ALL' end,                   -- before BLOCKED: whom the creator hid is told what all are told
    case when app.blocked_by(c.owner_id, c.account_id) then 'BLOCKED' end);
exception when others then return 'UNCHECKED';
end $$;

-- VD-516.11: a line that sexualises a child is a sealed case in the same moment, and the creator never sees it (0032).
create function app.comment_to_lane() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.join_case('comment', new.id, app.clock('child_safety'));
  return null;
end $$;
create trigger comment_to_lane after insert or update of reason on app.comments for each row when (new.reason = 'CHILD') execute function app.comment_to_lane();

-- VD-516.09: what the creator did not look at for 60 days goes, and its words stay closed away for 180 days more (0032). A block can still
-- be lifted, and a case has an end of its own.
create index comments_unseen_idx on app.comments (coalesce(edited_at, created_at)) where state = 'held' and reason not in ('BLOCKED', 'CHILD');
create function app.drop_unseen(p_rows integer) returns setof uuid language sql security definer set search_path = '' as $$
  with old as (select id, account_id, body from app.comments where state = 'held' and reason not in ('BLOCKED', 'CHILD')
      and coalesce(edited_at, created_at) < now() - interval '60 days' limit p_rows for update skip locked),
    kept as (insert into app.kept_comments (comment_id, account_id, body, cause) select id, account_id, body, 'unseen' from old on conflict do nothing)
  update app.comments c set state = 'deleted', body = '', plain = '', reason = null, hearted = false from old where c.id = old.id returning c.id $$;

-- VD-516.12: seniors change the platform's list, and the next comment on every process is judged by it. A word's id is made of its letters,
-- so the staff's log can name it without a text.
create function app.staff_words() returns table (id uuid, word text, category text) language sql stable security definer set search_path = '' as $$
  select md5(w.word)::uuid, w.typed, w.category from app.words w
    where w.owner_id is null and (select app.has_role('reviewer', 'senior')) order by w.category, w.word $$;
create function app.staff_word(p_word text, p_typed text, p_category text) returns uuid language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_role('senior') then raise exception 'only a senior changes the list' using errcode = 'TS003'; end if;
  if p_word = '' then raise exception 'a word has letters' using errcode = 'TS011'; end if;
  insert into app.words as w (word, typed, category) values (p_word, p_typed, p_category)
    on conflict (owner_id, word) do update set category = excluded.category where w.category <> excluded.category;
  if found then perform app.log_act('word.add', null, md5(p_word)::uuid, p_category); end if;
  return md5(p_word)::uuid;
end $$;
create function app.staff_word_out(p_id uuid) returns boolean language plpgsql security definer set search_path = '' as $$
declare v_category text;
begin
  if not app.has_role('senior') then raise exception 'only a senior changes the list' using errcode = 'TS003'; end if;
  delete from app.words w where w.owner_id is null and md5(w.word)::uuid = p_id returning w.category into v_category;
  if not found then raise exception 'no such word' using errcode = 'TS001'; end if;
  perform app.log_act('word.remove', null, p_id, v_category);
  return true;
end $$;
revoke all on function app.held_word(text, uuid, boolean), app.said_before(app.comments), app.comment_to_lane(), app.drop_unseen(integer),
  app.staff_words(), app.staff_word(text, text, text), app.staff_word_out(uuid) from public;
grant execute on function app.held_word(text, uuid, boolean), app.staff_words(), app.staff_word(text, text, text), app.staff_word_out(uuid) to app_user;
grant execute on function app.drop_unseen(integer) to app_worker;

-- The platform's list to begin with; staff add to it. A word stands as people type it and in the normal form of policy/words, which is newer
-- than the rows of 0032.
alter table app.words no force row level security;
delete from app.words where owner_id is null;
insert into app.words (word, typed, category) values
  ('kuta', 'kutta', 'abuse'), ('kute', 'kutte', 'abuse'), ('kutiya', 'kutiya', 'abuse'), ('kutiye', 'kutiye', 'abuse'), ('kamina', 'kamina', 'abuse'), ('kamine', 'kamine', 'abuse'),
  ('kaminey', 'kaminey', 'abuse'), ('harami', 'harami', 'abuse'), ('haramiyon', 'haramiyon', 'abuse'), ('haramkhor', 'haramkhor', 'abuse'), ('haramjada', 'haramzada', 'abuse'),
  ('haramjade', 'haramzade', 'abuse'), ('haramjadi', 'haramzadi', 'abuse'), ('chutiya', 'chutiya', 'abuse'), ('chutiye', 'chutiye', 'abuse'), ('chutiyo', 'chutiyo', 'abuse'),
  ('chutia', 'chutia', 'abuse'), ('chutya', 'chutya', 'abuse'), ('chutiyapa', 'chutiyapa', 'abuse'), ('madarchod', 'madarchod', 'abuse'), ('maderchod', 'maderchod', 'abuse'),
  ('mdrchod', 'mdrchod', 'abuse'), ('bhenchod', 'bhenchod', 'abuse'), ('behenchod', 'behenchod', 'abuse'), ('bahenchod', 'bahenchod', 'abuse'), ('bahanchod', 'बहनचोद', 'abuse'),
  ('bhnchod', 'bhnchod', 'abuse'), ('bhosdike', 'bhosdike', 'abuse'), ('bhosdi', 'bhosdi', 'abuse'), ('bhosdivale', 'bhosdiwale', 'abuse'), ('bhosda', 'bhosda', 'abuse'),
  ('bsdk', 'bsdk', 'abuse'), ('bakchod', 'bakchod', 'abuse'), ('bakchodi', 'bakchodi', 'abuse'), ('gandu', 'gandu', 'abuse'), ('gand', 'gaand', 'abuse'), ('jhatu', 'jhatu', 'abuse'),
  ('jhantu', 'jhantu', 'abuse'), ('jhant', 'jhant', 'abuse'), ('bhadva', 'bhadwa', 'abuse'), ('bhadve', 'bhadwe', 'abuse'), ('randi', 'randi', 'abuse'), ('randiyan', 'randiyan', 'abuse'),
  ('randva', 'randwa', 'abuse'), ('rakhail', 'rakhail', 'abuse'), ('chinal', 'chinal', 'abuse'), ('kanjar', 'kanjar', 'abuse'), ('hijda', 'hijda', 'abuse'), ('chamar', 'chamar', 'abuse'),
  ('chuhra', 'chuhra', 'abuse'), ('bhangi', 'bhangi', 'abuse'), ('katua', 'katua', 'abuse'), ('katva', 'katwa', 'abuse'), ('bkl', 'bkl', 'abuse'), ('mkc', 'mkc', 'abuse'),
  ('tmkc', 'tmkc', 'abuse'), ('lauda', 'lauda', 'abuse'), ('lavda', 'lawda', 'abuse'), ('loda', 'loda', 'abuse'), ('laude', 'laude', 'abuse'), ('lavde', 'lavde', 'abuse'),
  ('fuk', 'fuck', 'abuse'), ('fuks', 'fucks', 'abuse'), ('fuking', 'fucking', 'abuse'), ('fuker', 'fucker', 'abuse'), ('fuked', 'fucked', 'abuse'), ('fk', 'fck', 'abuse'),
  ('motherfuker', 'motherfucker', 'abuse'), ('bitch', 'bitch', 'abuse'), ('bitches', 'bitches', 'abuse'), ('bastard', 'bastard', 'abuse'), ('bastards', 'bastards', 'abuse'),
  ('ashole', 'asshole', 'abuse'), ('asholes', 'assholes', 'abuse'), ('slut', 'slut', 'abuse'), ('sluts', 'sluts', 'abuse'), ('vhore', 'whore', 'abuse'), ('vhores', 'whores', 'abuse'),
  ('cunt', 'cunt', 'abuse'), ('dikhead', 'dickhead', 'abuse'), ('retard', 'retard', 'abuse'), ('retarded', 'retarded', 'abuse'), ('niger', 'nigger', 'abuse'), ('niga', 'nigga', 'abuse'),
  ('fagot', 'faggot', 'abuse'), ('suar', 'suar', 'abuse'), ('suvar', 'suvar', 'abuse'), ('lodu', 'lodu', 'abuse'), ('lode', 'lode', 'abuse'), ('lavdu', 'lavdu', 'abuse'),
  ('hijde', 'hijde', 'abuse'), ('hijdo', 'hijdo', 'abuse'), ('hijre', 'hijre', 'abuse'), ('katue', 'katue', 'abuse'), ('katuon', 'katuon', 'abuse'), ('katuve', 'katuwe', 'abuse'),
  ('randikhana', 'randikhana', 'abuse'), ('betichod', 'betichod', 'abuse'), ('madharchod', 'madharchod', 'abuse'), ('maderjat', 'maderjaat', 'abuse'), ('gandmasti', 'gandmasti', 'abuse'),
  ('bhosad', 'bhosad', 'abuse'), ('bhosadi', 'bhosadi', 'abuse'), ('bhosadchod', 'bhosadchod', 'abuse'), ('chutmarika', 'chutmarika', 'abuse'), ('chutmarani', 'chutmarani', 'abuse'),
  ('jhat', 'jhaat', 'abuse'), ('gandfat', 'gandfat', 'abuse'), ('kanjri', 'kanjri', 'abuse'), ('chuhda', 'chuhda', 'abuse'), ('bhimta', 'bhimta', 'abuse'), ('bhimte', 'bhimte', 'abuse'),
  ('dhed', 'dhed', 'abuse'), ('motherfukers', 'motherfuckers', 'abuse'), ('fukin', 'fuckin', 'abuse'), ('fukers', 'fuckers', 'abuse'), ('stfu', 'stfu', 'abuse'), ('dumbas', 'dumbass', 'abuse'),
  ('jakas', 'jackass', 'abuse'), ('shithead', 'shithead', 'abuse'), ('vanker', 'wanker', 'abuse'), ('tvat', 'twat', 'abuse'), ('prik', 'prick', 'abuse'), ('cunts', 'cunts', 'abuse'),
  ('nigas', 'niggas', 'abuse'), ('fag', 'fag', 'abuse'), ('fags', 'fags', 'abuse'), ('skank', 'skank', 'abuse'), ('huker', 'hooker', 'abuse'), ('rand', 'raand', 'abuse'),
  ('kaminon', 'kaminon', 'abuse'), ('kaminapan', 'kaminapan', 'abuse'), ('behanchod', 'behanchod', 'abuse'), ('lavdya', 'lavdya', 'abuse'), ('bhosdivala', 'bhosdiwala', 'abuse'),
  ('chodu', 'chodu', 'abuse'), ('chodumal', 'chodumal', 'abuse'), ('ghasti', 'ghasti', 'abuse'), ('gashti', 'gashti', 'abuse'), ('najayaj', 'najayaz', 'abuse'), ('kuti', 'kutti', 'abuse'),
  ('kutiyan', 'kuttiyan', 'abuse'), ('cutiya', 'cutiya', 'abuse'), ('cutiye', 'cutiye', 'abuse'), ('sluty', 'slutty', 'abuse'), ('bhosdika', 'bhosdika', 'abuse'),
  ('madarchodo', 'madarchodo', 'abuse'), ('madarchodon', 'madarchodon', 'abuse'), ('behenchodo', 'behenchodo', 'abuse'), ('haramkhoro', 'haramkhoro', 'abuse'),
  ('haramkhoron', 'haramkhoron', 'abuse'), ('chutiyon', 'chutiyon', 'abuse'), ('bastardly', 'bastardly', 'abuse'), ('bitchy', 'bitchy', 'abuse'), ('bhosdiki', 'bhosdiki', 'abuse'),
  ('bhosdikey', 'bhosdikey', 'abuse'), ('madar chod', 'madar chod', 'abuse'), ('bhen chod', 'bhen chod', 'abuse'), ('behen chod', 'behen chod', 'abuse'), ('nich jat', 'neech jaat', 'abuse'),
  ('fak yu', 'फक यू', 'abuse'), ('beti chod', 'beti chod', 'abuse'), ('behan chod', 'behan chod', 'abuse'), ('bahan chod', 'bahan chod', 'abuse'), ('pakistan jao', 'pakistan jao', 'abuse'),
  ('pakistan bhej', 'pakistan bhej', 'abuse'), ('tati kha', 'tatti kha', 'abuse'), ('gu kha', 'gu kha', 'abuse'), ('land le', 'land le', 'abuse'), ('mc bc', 'mc bc', 'abuse'),
  ('haram ki aulad', 'haram ki aulad', 'abuse'), ('piece of shit', 'piece of shit', 'abuse'), ('teri ma chod', 'teri maa chod', 'abuse'), ('teri ma chud', 'teri maa chud', 'abuse'),
  ('pakistan chale jao', 'pakistan chale jao', 'abuse'), ('go to pakistan', 'go to pakistan', 'abuse'), ('teri ma behen', 'teri maa behen', 'abuse'), ('ma behen ek', 'maa behen ek', 'abuse'),
  ('go bak to your country', 'go back to your country', 'abuse'), ('kys', 'kys', 'threat'), ('kil you', 'kill you', 'threat'), ('kil yourself', 'kill yourself', 'threat'),
  ('go die', 'go die', 'threat'), ('mar dalunga', 'maar dalunga', 'threat'), ('kat dunga', 'kaat dunga', 'threat'), ('jinda jala', 'zinda jala', 'threat'), ('utha lunga', 'utha lunga', 'threat'),
  ('jala dunga', 'jala dunga', 'threat'), ('kat dalunga', 'kaat dalunga', 'threat'), ('murder you', 'murder you', 'threat'), ('kil u', 'kill u', 'threat'),
  ('hang yourself', 'hang yourself', 'threat'), ('acid dalunga', 'acid daalunga', 'threat'), ('tujhe marunga', 'tujhe maarunga', 'threat'), ('hadi tod', 'haddi tod', 'threat'),
  ('get cancer', 'get cancer', 'threat'), ('drop dead', 'drop dead', 'threat'), ('shut you', 'shoot you', 'threat'), ('stab you', 'stab you', 'threat'), ('tera murder', 'tera murder', 'threat'),
  ('tera adres', 'tera address', 'threat'), ('kil urself', 'kill urself', 'threat'), ('jan se marunga', 'jaan se maarunga', 'threat'), ('ghar se utha', 'ghar se utha', 'threat'),
  ('jan se marenge', 'jaan se maarenge', 'threat'), ('goli mar dunga', 'goli maar dunga', 'threat'), ('goli mar denge', 'goli maar denge', 'threat'),
  ('utha le jaunga', 'utha le jaunga', 'threat'), ('acid dal dunga', 'acid daal dunga', 'threat'), ('acid fenk dunga', 'acid phenk dunga', 'threat'),
  ('acid fek dunga', 'acid fek dunga', 'threat'), ('acid on you', 'acid on you', 'threat'), ('acid on your', 'acid on your', 'threat'), ('esid dal dunga', 'एसिड डाल दूंगा', 'threat'),
  ('tejab dal dunga', 'तेज़ाब डाल दूंगा', 'threat'), ('tejab fenk dunga', 'tezab phenk dunga', 'threat'), ('tujhe marva dunga', 'tujhe marwa dunga', 'threat'),
  ('pit pit ke', 'pit pit ke', 'threat'), ('jinda gad dunga', 'zinda gaad dunga', 'threat'), ('kat ke fek', 'kaat ke fek', 'threat'), ('kat ke fenk', 'kaat ke phenk', 'threat'),
  ('tange tod dunga', 'tange tod dunga', 'threat'), ('hath pair tod', 'haath pair tod', 'threat'), ('slit your throat', 'slit your throat', 'threat'),
  ('cut your throat', 'cut your throat', 'threat'), ('hope you die', 'hope you die', 'threat'), ('you should die', 'you should die', 'threat'), ('beat you up', 'beat you up', 'threat'),
  ('break your legs', 'break your legs', 'threat'), ('burn you alive', 'burn you alive', 'threat'), ('chaku mar dunga', 'chaku maar dunga', 'threat'),
  ('goli mar dungi', 'goli maar dungi', 'threat'), ('uda dunga tujhe', 'uda dunga tujhe', 'threat'), ('tujhe uda dunga', 'tujhe uda dunga', 'threat'), ('jan le lunga', 'jaan le lunga', 'threat'),
  ('jan se mar dunga', 'jaan se maar dunga', 'threat'), ('jan se mar denge', 'jaan se maar denge', 'threat'), ('jan se mar dungi', 'jaan se maar dungi', 'threat'),
  ('utha ke le jaunga', 'utha ke le jaunga', 'threat'), ('tera ghar pata hai', 'tera ghar pata hai', 'threat'), ('find vhere you live', 'find where you live', 'threat'),
  ('knov vhere you live', 'know where you live', 'threat'), ('porn', 'porn', 'sexual'), ('porno', 'porno', 'sexual'), ('pornhub', 'pornhub', 'sexual'), ('nude', 'nude', 'sexual'),
  ('nudes', 'nudes', 'sexual'), ('nyud', 'न्यूड', 'sexual'), ('nangi', 'nangi', 'sexual'), ('sex', 'sex', 'sexual'), ('sexy', 'sexy', 'sexual'), ('sexi', 'sexi', 'sexual'),
  ('seks', 'सेक्स', 'sexual'), ('seksi', 'सेक्सी', 'sexual'), ('blovjob', 'blowjob', 'sexual'), ('bubs', 'boobs', 'sexual'), ('bubies', 'boobies', 'sexual'), ('tits', 'tits', 'sexual'),
  ('penis', 'penis', 'sexual'), ('vagina', 'vagina', 'sexual'), ('horny', 'horny', 'sexual'), ('milf', 'milf', 'sexual'), ('pusy', 'pussy', 'sexual'), ('chut', 'chut', 'sexual'),
  ('chudai', 'chudai', 'sexual'), ('lund', 'lund', 'sexual'), ('chuchi', 'chuchi', 'sexual'), ('bra', 'bra', 'sexual'), ('panty', 'panty', 'sexual'), ('panties', 'panties', 'sexual'),
  ('diks', 'dicks', 'sexual'), ('cuming', 'cumming', 'sexual'), ('handjob', 'handjob', 'sexual'), ('anal', 'anal', 'sexual'), ('hentai', 'hentai', 'sexual'), ('xvideos', 'xvideos', 'sexual'),
  ('xnx', 'xnxx', 'sexual'), ('masturbate', 'masturbate', 'sexual'), ('masturbation', 'masturbation', 'sexual'), ('muth', 'muth', 'sexual'), ('pelunga', 'pelunga', 'sexual'),
  ('chudegi', 'chudegi', 'sexual'), ('chudakad', 'chudakkad', 'sexual'), ('thrisam', 'थ्रीसम', 'sexual'), ('thrisome', 'threesome', 'sexual'), ('pornograf', 'pornograph', 'sexual'),
  ('niple', 'nipple', 'sexual'), ('niples', 'nipples', 'sexual'), ('cleavage', 'cleavage', 'sexual'), ('upskirt', 'upskirt', 'sexual'), ('chuche', 'chuche', 'sexual'),
  ('pornografy', 'pornography', 'sexual'), ('pornografic', 'pornographic', 'sexual'), ('masturbating', 'masturbating', 'sexual'), ('dik pic', 'dick pic', 'sexual'),
  ('cal girl', 'call girl', 'sexual'), ('bf video', 'bf video', 'sexual'), ('desi ms', 'desi mms', 'sexual'), ('viral ms', 'viral mms', 'sexual'), ('suk my', 'suck my', 'sexual'),
  ('my dik', 'my dick', 'sexual'), ('your dik', 'your dick', 'sexual'), ('escort service', 'escort service', 'sexual'), ('jerk of', 'jerk off', 'sexual'), ('chus le', 'chus le', 'sexual'),
  ('chus lo', 'chus lo', 'sexual'), ('pel dunga', 'pel dunga', 'sexual'), ('pel diya', 'pel diya', 'sexual'), ('land dikha', 'land dikha', 'sexual'), ('land chus', 'land chus', 'sexual'),
  ('land khada', 'land khada', 'sexual'), ('nanga nach', 'nanga nach', 'sexual'), ('dudh dikha', 'dudh dikha', 'sexual'), ('kapde utar', 'kapde utar', 'sexual'),
  ('kapde utaro', 'kapde utaro', 'sexual'), ('hot video', 'hot video', 'sexual'), ('escort girl', 'escort girl', 'sexual'), ('rape karunga', 'rape karunga', 'sexual'),
  ('rape karo', 'rape karo', 'sexual'), ('rape you', 'rape you', 'sexual'), ('rape u', 'rape u', 'sexual'), ('deserve rape', 'deserve rape', 'sexual'), ('get raped', 'get raped', 'sexual'),
  ('rep karunga', 'रेप करूंगा', 'sexual'), ('jism dikha', 'jism dikha', 'sexual'), ('send pics', 'send pics', 'sexual'), ('bur chod', 'bur chod', 'sexual'), ('lik my', 'lick my', 'sexual'),
  ('ride my', 'ride my', 'sexual'), ('kis do', 'kiss do', 'sexual'), ('hot foto', 'hot photo', 'sexual'), ('hot pics', 'hot pics', 'sexual'), ('hot pic', 'hot pic', 'sexual'),
  ('hot fotos', 'hot photos', 'sexual'), ('cal girls', 'call girls', 'sexual'), ('hot videos', 'hot videos', 'sexual'), ('land dikhaun', 'लंड दिखाऊं', 'sexual'),
  ('land dikhao', 'लंड दिखाओ', 'sexual'), ('land chuso', 'लंड चूसो', 'sexual'), ('kya mal hai', 'kya maal hai', 'sexual'), ('muh me le', 'muh me le', 'sexual'),
  ('muh me lega', 'muh me lega', 'sexual'), ('muh me legi', 'muh me legi', 'sexual'), ('muh mein le', 'muh mein le', 'sexual'), ('rat ka rate', 'raat ka rate', 'sexual'),
  ('rape kar dena', 'rape kar dena', 'sexual'), ('rape kar dunga', 'rape kar dunga', 'sexual'), ('rape kar do', 'rape kar do', 'sexual'), ('rape kar du', 'rape kar du', 'sexual'),
  ('rape karna chahiye', 'rape karna chahiye', 'sexual'), ('should rape her', 'should rape her', 'sexual'), ('should be raped', 'should be raped', 'sexual'),
  ('rep kar dena', 'रेप कर देना', 'sexual'), ('rep kar dunga', 'रेप कर दूंगा', 'sexual'), ('rep kar do', 'रेप कर दो', 'sexual'), ('slip vith me', 'sleep with me', 'sexual'),
  ('send your pics', 'send your pics', 'sexual'), ('apni foto bhej', 'apni photo bhej', 'sexual'), ('number do apna', 'number do apna', 'sexual'), ('apna number do', 'apna number do', 'sexual'),
  ('video cal karo', 'video call karo', 'sexual'), ('mere rum pe', 'mere room pe', 'sexual'), ('kamre pe aja', 'kamre pe aaja', 'sexual'), ('kamre me aja', 'kamre me aaja', 'sexual'),
  ('rum pe aja', 'room pe aaja', 'sexual'), ('deserve to be raped', 'deserve to be raped', 'sexual'), ('forex', 'forex', 'spam'), ('ixbet', '1xbet', 'spam'), ('onlyfans', 'onlyfans', 'spam'),
  ('giveavay', 'giveaway', 'spam'), ('mlm', 'mlm', 'spam'), ('astrologer', 'astrologer', 'spam'), ('vashikaran', 'vashikaran', 'spam'), ('earn daily', 'earn daily', 'spam'),
  ('daily income', 'daily income', 'spam'), ('online earning', 'online earning', 'spam'), ('fri recharge', 'free recharge', 'spam'), ('fri folovers', 'free followers', 'spam'),
  ('fri diamonds', 'free diamonds', 'spam'), ('loan aproved', 'loan approved', 'spam'), ('instant loan', 'instant loan', 'spam'), ('join telegram', 'join telegram', 'spam'),
  ('telegram chanel', 'telegram channel', 'spam'), ('vhatsap karo', 'whatsapp karo', 'spam'), ('vhatsap number', 'whatsapp number', 'spam'), ('paise kamao', 'paise kamao', 'spam'),
  ('paisa kamao', 'paisa kamao', 'spam'), ('folov bak', 'follow back', 'spam'), ('beting ap', 'betting app', 'spam'), ('sata matka', 'satta matka', 'spam'), ('sata king', 'satta king', 'spam'),
  ('vin cash', 'win cash', 'spam'), ('guarantid profit', 'guaranteed profit', 'spam'), ('paisa double', 'paisa double', 'spam'), ('investment plan', 'investment plan', 'spam'),
  ('bitcoin invest', 'bitcoin invest', 'spam'), ('crypto invest', 'crypto invest', 'spam'), ('kbc lotery', 'kbc lottery', 'spam'), ('lotery viner', 'lottery winner', 'spam'),
  ('adult group', 'adult group', 'spam'), ('chainal sabsakraib', 'चैनल सब्सक्राइब', 'spam'), ('chanel subscribe', 'channel subscribe', 'spam'), ('teligram chainal', 'टेलीग्राम चैनल', 'spam'),
  ('telegram join', 'telegram join', 'spam'), ('telegram group', 'telegram group', 'spam'), ('vhatsaep karo', 'व्हाट्सएप करो', 'spam'), ('votsaip karo', 'वॉट्सऐप करो', 'spam'),
  ('dm for', 'dm for', 'spam'), ('inbox me', 'inbox me', 'spam'), ('clik here', 'click here', 'spam'), ('clik karo', 'click karo', 'spam'), ('visit my', 'visit my', 'spam'),
  ('cash prije', 'cash prize', 'spam'), ('paise double', 'paise double', 'spam'), ('trading tips', 'trading tips', 'spam'), ('online beting', 'online betting', 'spam'),
  ('beting tips', 'betting tips', 'spam'), ('fri gift', 'free gift', 'spam'), ('muft richarj', 'मुफ्त रिचार्ज', 'spam'), ('fri richarj', 'फ्री रिचार्ज', 'spam'),
  ('loan chahiye', 'loan chahiye', 'spam'), ('lon chahie', 'लोन चाहिए', 'spam'), ('personal loan', 'personal loan', 'spam'), ('roj kamao', 'roz kamao', 'spam'),
  ('daily kamao', 'daily kamao', 'spam'), ('lakho kamao', 'lakho kamao', 'spam'), ('kamao ghar', 'kamao ghar', 'spam'), ('earn vith', 'earn with', 'spam'), ('mesage nov', 'message now', 'spam'),
  ('online casino', 'online casino', 'spam'), ('mahina kama', 'mahina kama', 'spam'), ('hajar kamao', 'hazar kamao', 'spam'), ('contact karo', 'contact karo', 'spam'),
  ('sampark kare', 'sampark kare', 'spam'), ('sanpark karen', 'संपर्क करें', 'spam'), ('get rich', 'get rich', 'spam'), ('crypto trading', 'crypto trading', 'spam'),
  ('trading signals', 'trading signals', 'spam'), ('rumy game', 'rummy game', 'spam'), ('paytm karo', 'paytm karo', 'spam'), ('upi karo', 'upi karo', 'spam'),
  ('comision milega', 'commission milega', 'spam'), ('referal code', 'referral code', 'spam'), ('promo code', 'promo code', 'spam'), ('ap link', 'app link', 'spam'),
  ('buy folovers', 'buy followers', 'spam'), ('buy likes', 'buy likes', 'spam'), ('roj milega', 'roz milega', 'spam'), ('roj milenge', 'roz milenge', 'spam'),
  ('earn money online', 'earn money online', 'spam'), ('join my telegram', 'join my telegram', 'spam'), ('telegram pe ao', 'telegram pe aao', 'spam'),
  ('ghar baithe kamao', 'ghar baithe kamao', 'spam'), ('ghar baithe paise', 'ghar baithe paise', 'spam'), ('link in bio', 'link in bio', 'spam'), ('chek my bio', 'check my bio', 'spam'),
  ('bio me link', 'bio me link', 'spam'), ('bio mein link', 'bio mein link', 'spam'), ('link mere bio', 'link mere bio', 'spam'), ('profile mein link', 'profile mein link', 'spam'),
  ('subscribe my chanel', 'subscribe my channel', 'spam'), ('folov for folov', 'follow for follow', 'spam'), ('sub for sub', 'sub for sub', 'spam'), ('like for like', 'like for like', 'spam'),
  ('double your money', 'double your money', 'spam'), ('luky drav viner', 'lucky draw winner', 'spam'), ('ful movie link', 'full movie link', 'spam'), ('link bayo men', 'लिंक बायो में', 'spam'),
  ('bayo men link', 'बायो में लिंक', 'spam'), ('bayo men hai', 'बायो में है', 'spam'), ('link bio me', 'link bio me', 'spam'), ('chainal ko sabsakraib', 'चैनल को सब्सक्राइब', 'spam'),
  ('chanel ko subscribe', 'channel ko subscribe', 'spam'), ('subscribe karo mera', 'subscribe karo mera', 'spam'), ('teligram pe ao', 'टेलीग्राम पे आओ', 'spam'),
  ('teligram par ao', 'टेलीग्राम पर आओ', 'spam'), ('telegram par ao', 'telegram par aao', 'spam'), ('dm me for', 'dm me for', 'spam'), ('mesage me nov', 'message me now', 'spam'),
  ('clik on link', 'click on link', 'spam'), ('chek my chanel', 'check my channel', 'spam'), ('chanel pe ao', 'channel pe aao', 'spam'), ('part time kam', 'part time kaam', 'spam'),
  ('earn from home', 'earn from home', 'spam'), ('earn from your', 'earn from your', 'spam'), ('earn up to', 'earn up to', 'spam'), ('make money online', 'make money online', 'spam'),
  ('ful series fri', 'full series free', 'spam'), ('vhatsap group join', 'whatsapp group join', 'spam'), ('join vhatsap group', 'join whatsapp group', 'spam'),
  ('ghar baithe kama', 'ghar baithe kama', 'spam'), ('profile pe jao', 'profile pe jao', 'spam'), ('profile pe link', 'profile pe link', 'spam'), ('chek my profile', 'check my profile', 'spam'),
  ('clik my profile', 'click my profile', 'spam'), ('ask me hov', 'ask me how', 'spam'), ('refer karo aur', 'refer karo aur', 'spam'),
  ('netvork marketing join', 'network marketing join', 'spam'), ('love problem solution', 'love problem solution', 'spam'), ('blak magic specialist', 'black magic specialist', 'spam'),
  ('baba ji contact', 'baba ji contact', 'spam'), ('ap dovnload karo', 'app download karo', 'spam'), ('aip daunlod karo', 'ऐप डाउनलोड करो', 'spam'), ('text me on', 'text me on', 'spam'),
  ('msg me on', 'msg me on', 'spam'), ('earn money from home', 'earn money from home', 'spam'), ('link in my bio', 'link in my bio', 'spam'),
  ('subscribe to my chanel', 'subscribe to my channel', 'spam'), ('link in my profile', 'link in my profile', 'spam'), ('ghar se kam karo', 'ghar se kaam karo', 'spam'),
  ('al episodes fri at', 'all episodes free at', 'spam'), ('child', 'child', 'child'), ('children', 'children', 'child'), ('kid', 'kid', 'child'), ('kids', 'kids', 'child'),
  ('minor', 'minor', 'child'), ('minors', 'minors', 'child'), ('underage', 'underage', 'child'), ('schulgirl', 'schoolgirl', 'child'), ('bachi', 'bachi', 'child'), ('bacha', 'bacha', 'child'),
  ('bache', 'bache', 'child'), ('bachon', 'bachon', 'child'), ('bachiyan', 'bachiyan', 'child'), ('bachiyon', 'bachiyon', 'child'), ('nabalig', 'nabalig', 'child'),
  ('nabaligh', 'nabaligh', 'child'), ('nabalik', 'नाबालिक', 'child'), ('kishori', 'kishori', 'child'), ('pretin', 'preteen', 'child'), ('todler', 'toddler', 'child'), ('loli', 'loli', 'child'),
  ('schul girl', 'school girl', 'child'), ('schul boy', 'school boy', 'child'), ('schul kid', 'school kid', 'child'), ('litle girl', 'little girl', 'child'), ('litle boy', 'little boy', 'child'),
  ('choti ladki', 'choti ladki', 'child'), ('chota ladka', 'chota ladka', 'child'), ('skul garl', 'स्कूल गर्ल', 'child'), ('skul ki ladki', 'स्कूल की लड़की', 'child'),
  ('schul ki ladki', 'school ki ladki', 'child'), ('pagal', 'pagal', 'mild'), ('pagli', 'pagli', 'mild'), ('bevakuf', 'bewakoof', 'mild'), ('bevkuf', 'bevkuf', 'mild'),
  ('gadha', 'gadha', 'mild'), ('gadhe', 'gadhe', 'mild'), ('ulu', 'ullu', 'mild'), ('nalayak', 'nalayak', 'mild'), ('badtamij', 'badtameez', 'mild'), ('badatmij', 'बदतमीज़', 'mild'),
  ('besharam', 'besharam', 'mild'), ('sala', 'saala', 'mild'), ('sale', 'saale', 'mild'), ('sali', 'saali', 'mild'), ('kamini', 'kamini', 'mild'), ('chamcha', 'chamcha', 'mild'),
  ('ghatiya', 'ghatiya', 'mild'), ('bakvas', 'bakwas', 'mild'), ('nautanki', 'nautanki', 'mild'), ('chaka', 'chhakka', 'mild'), ('tharki', 'tharki', 'mild'), ('gobar', 'gobar', 'mild'),
  ('mc', 'mc', 'mild'), ('bc', 'bc', 'mild'), ('stupid', 'stupid', 'mild'), ('idiot', 'idiot', 'mild'), ('idiots', 'idiots', 'mild'), ('moron', 'moron', 'mild'), ('loser', 'loser', 'mild'),
  ('dumb', 'dumb', 'mild'), ('damn', 'damn', 'mild'), ('hel', 'hell', 'mild'), ('crap', 'crap', 'mild'), ('shit', 'shit', 'mild'), ('bulshit', 'bullshit', 'mild'), ('dik', 'dick', 'mild'),
  ('cok', 'cock', 'mild'), ('ugly', 'ugly', 'mild'), ('disgusting', 'disgusting', 'mild'), ('pathetic', 'pathetic', 'mild'), ('rape', 'rape', 'mild'), ('jihadi', 'jihadi', 'mild'),
  ('gavar', 'gawar', 'mild'), ('ganvar', 'गंवार', 'mild'), ('besura', 'besura', 'mild'), ('hijra', 'hijra', 'mild'), ('raped', 'raped', 'mild'), ('rapist', 'rapist', 'mild'),
  ('chapri', 'chapri', 'mild'), ('tati', 'tatti', 'mild'), ('bhikhari', 'bhikhari', 'mild'), ('nanga', 'nanga', 'mild'), ('mulah', 'mullah', 'mild'), ('fat', 'fat', 'mild'),
  ('aukat', 'aukat', 'mild'), ('besharm', 'besharm', 'mild'), ('prostitute', 'prostitute', 'mild'), ('chup kar', 'chup kar', 'mild'), ('mar ja', 'mar ja', 'mild'), ('mar jao', 'mar jao', 'mild'),
  ('dafa ho', 'dafa ho', 'mild'), ('shut up', 'shut up', 'mild'), ('pis of', 'piss off', 'mild'), ('ulu ka patha', 'ullu ka pattha', 'mild'), ('bhad mein ja', 'bhaad mein ja', 'mild'),
  ('teri ma ki', 'teri maa ki', 'mild'), ('part time job', 'part time job', 'mild'), ('chuti', 'chhutti', 'fine'), ('kami na', 'kami na', 'fine'), ('nude shade', 'nude shade', 'fine'),
  ('nude colour', 'nude colour', 'fine'), ('nude color', 'nude color', 'fine'), ('nude lipstik', 'nude lipstick', 'fine'), ('nude makeup', 'nude makeup', 'fine'),
  ('nude pink', 'nude pink', 'fine'), ('sex education', 'sex education', 'fine'), ('sex ratio', 'sex ratio', 'fine'), ('chut gai', 'छूट गई', 'fine'), ('chut gaya', 'छूट गया', 'fine'),
  ('chut gae', 'छूट गए', 'fine'), ('chut gayi', 'छूट गयी', 'fine'), ('chut gaye', 'छूट गये', 'fine'), ('chut jae', 'छूट जाए', 'fine'), ('chut jaye', 'छूट जाये', 'fine'),
  ('chut jaega', 'छूट जाएगा', 'fine'), ('chut jaegi', 'छूट जाएगी', 'fine'), ('chut jaenge', 'छूट जाएंगे', 'fine'), ('chut jata', 'छूट जाता', 'fine'), ('chut jati', 'छूट जाती', 'fine'),
  ('chut jate', 'छूट जाते', 'fine'), ('chut jana', 'छूट जाना', 'fine'), ('chut jane', 'छूट जाने', 'fine'), ('chut raha', 'छूट रहा', 'fine'), ('chut rahi', 'छूट रही', 'fine'),
  ('chut rahe', 'छूट रहे', 'fine'), ('chut na', 'छूट ना', 'fine'), ('chut hi', 'छूट ही', 'fine'), ('chut chuka', 'छूट चुका', 'fine'), ('chut chuki', 'छूट चुकी', 'fine'),
  ('chut chuke', 'छूट चुके', 'fine'), ('chut jayega', 'chhut jayega', 'fine'), ('chut jayegi', 'chhut jayegi', 'fine'), ('percent chut', 'percent छूट', 'fine'), ('same sex', 'same sex', 'fine');
-- The age of a child, said in years.
insert into app.words (word, typed, category)
  select n || ' ' || x.word, n || ' ' || x.typed, 'child' from generate_series(1, 17) n,
    (values ('sal ki', 'saal ki'), ('sal ka', 'saal ka'), ('sal ke', 'saal ke'), ('year old', 'year old')) x (word, typed);
alter table app.words force row level security;
