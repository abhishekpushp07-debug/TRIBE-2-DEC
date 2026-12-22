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
  ('kuta', 'kutta', 'abuse'), ('kute', 'kutte', 'abuse'), ('kutiya', 'kutiya', 'abuse'), ('kutiye', 'kutiye', 'abuse'), ('kamina', 'kamina', 'abuse'),
  ('kamine', 'kamine', 'abuse'), ('kaminey', 'kaminey', 'abuse'), ('harami', 'harami', 'abuse'), ('haramiyon', 'haramiyon', 'abuse'),
  ('haramkhor', 'haramkhor', 'abuse'), ('haramakhor', 'हरामखोर', 'abuse'), ('haramjada', 'haramzada', 'abuse'), ('haramjade', 'haramzade', 'abuse'),
  ('haramjadi', 'haramzadi', 'abuse'), ('haramajada', 'हरामज़ादा', 'abuse'), ('haramajade', 'हरामज़ादे', 'abuse'),
  ('haramajadi', 'हरामज़ादी', 'abuse'), ('chutiya', 'chutiya', 'abuse'), ('chutiye', 'chutiye', 'abuse'), ('chutiyo', 'chutiyo', 'abuse'),
  ('chutia', 'chutia', 'abuse'), ('chutya', 'chutya', 'abuse'), ('chutiyapa', 'chutiyapa', 'abuse'), ('madarchod', 'madarchod', 'abuse'),
  ('madarachod', 'मादरचोद', 'abuse'), ('madar chod', 'madar chod', 'abuse'), ('maderchod', 'maderchod', 'abuse'), ('mdrchod', 'mdrchod', 'abuse'),
  ('bhenchod', 'bhenchod', 'abuse'), ('bhenachod', 'भेनचोद', 'abuse'), ('bhen chod', 'bhen chod', 'abuse'), ('behenchod', 'behenchod', 'abuse'),
  ('bahenchod', 'bahenchod', 'abuse'), ('bahanachod', 'बहनचोद', 'abuse'), ('behen chod', 'behen chod', 'abuse'), ('bhnchod', 'bhnchod', 'abuse'),
  ('bhosdike', 'bhosdike', 'abuse'), ('bhosadike', 'भोसड़ीके', 'abuse'), ('bhosdi', 'bhosdi', 'abuse'), ('bhosdivale', 'bhosdiwale', 'abuse'),
  ('bhosda', 'bhosda', 'abuse'), ('bsdk', 'bsdk', 'abuse'), ('bakchod', 'bakchod', 'abuse'), ('bakachod', 'बकचोद', 'abuse'),
  ('bakchodi', 'bakchodi', 'abuse'), ('gandu', 'gandu', 'abuse'), ('gand', 'gaand', 'abuse'), ('jhatu', 'jhatu', 'abuse'),
  ('jhantu', 'jhantu', 'abuse'), ('jhant', 'jhant', 'abuse'), ('bhadva', 'bhadwa', 'abuse'), ('bhadava', 'भड़वा', 'abuse'),
  ('bhadve', 'bhadwe', 'abuse'), ('randi', 'randi', 'abuse'), ('randiyan', 'randiyan', 'abuse'), ('randva', 'randwa', 'abuse'),
  ('rakhail', 'rakhail', 'abuse'), ('chinal', 'chinal', 'abuse'), ('suar ki aulad', 'suar ki aulad', 'abuse'), ('kanjar', 'kanjar', 'abuse'),
  ('hijda', 'hijda', 'abuse'), ('hijada', 'हिजड़ा', 'abuse'), ('chamar', 'chamar', 'abuse'), ('chuhra', 'chuhra', 'abuse'),
  ('bhangi', 'bhangi', 'abuse'), ('katua', 'katua', 'abuse'), ('katva', 'katwa', 'abuse'), ('nich jat', 'neech jaat', 'abuse'),
  ('bkl', 'bkl', 'abuse'), ('mkc', 'mkc', 'abuse'), ('tmkc', 'tmkc', 'abuse'), ('lauda', 'lauda', 'abuse'), ('lavda', 'lawda', 'abuse'),
  ('loda', 'loda', 'abuse'), ('laude', 'laude', 'abuse'), ('lavde', 'lavde', 'abuse'), ('fuk', 'fuck', 'abuse'), ('fuks', 'fucks', 'abuse'),
  ('fuking', 'fucking', 'abuse'), ('fuker', 'fucker', 'abuse'), ('fuked', 'fucked', 'abuse'), ('fk', 'fck', 'abuse'),
  ('motherfuker', 'motherfucker', 'abuse'), ('bitch', 'bitch', 'abuse'), ('bitches', 'bitches', 'abuse'), ('bastard', 'bastard', 'abuse'),
  ('bastards', 'bastards', 'abuse'), ('ashole', 'asshole', 'abuse'), ('asholes', 'assholes', 'abuse'), ('slut', 'slut', 'abuse'),
  ('sluts', 'sluts', 'abuse'), ('vhore', 'whore', 'abuse'), ('vhores', 'whores', 'abuse'), ('cunt', 'cunt', 'abuse'),
  ('dikhead', 'dickhead', 'abuse'), ('retard', 'retard', 'abuse'), ('retarded', 'retarded', 'abuse'), ('niger', 'nigger', 'abuse'),
  ('niga', 'nigga', 'abuse'), ('fagot', 'faggot', 'abuse'), ('fak yu', 'फक यू', 'abuse'), ('kil you', 'kill you', 'threat'),
  ('kil yourself', 'kill yourself', 'threat'), ('kys', 'kys', 'threat'), ('go die', 'go die', 'threat'),
  ('jan se mar dunga', 'jaan se maar dunga', 'threat'), ('jan se mar denge', 'jaan se maar denge', 'threat'),
  ('jan se marunga', 'jaan se maarunga', 'threat'), ('mar dalunga', 'maar dalunga', 'threat'), ('kat dunga', 'kaat dunga', 'threat'),
  ('jinda jala', 'zinda jala', 'threat'), ('acid atak', 'acid attack', 'threat'), ('acid dal', 'acid daal', 'threat'),
  ('utha lunga', 'utha lunga', 'threat'), ('ghar se utha', 'ghar se utha', 'threat'), ('porn', 'porn', 'sexual'), ('porno', 'porno', 'sexual'),
  ('pornhub', 'pornhub', 'sexual'), ('nude', 'nude', 'sexual'), ('nudes', 'nudes', 'sexual'), ('nyud', 'न्यूड', 'sexual'),
  ('nangi', 'nangi', 'sexual'), ('nangi foto', 'nangi photo', 'sexual'), ('sex', 'sex', 'sexual'), ('sexy', 'sexy', 'sexual'),
  ('sexi', 'sexi', 'sexual'), ('seks', 'सेक्स', 'sexual'), ('seksi', 'सेक्सी', 'sexual'), ('sex chat', 'sex chat', 'sexual'),
  ('sex video', 'sex video', 'sexual'), ('blovjob', 'blowjob', 'sexual'), ('bubs', 'boobs', 'sexual'), ('bubies', 'boobies', 'sexual'),
  ('tits', 'tits', 'sexual'), ('penis', 'penis', 'sexual'), ('vagina', 'vagina', 'sexual'), ('horny', 'horny', 'sexual'), ('milf', 'milf', 'sexual'),
  ('pusy', 'pussy', 'sexual'), ('dik pic', 'dick pic', 'sexual'), ('chut', 'chut', 'sexual'), ('chudai', 'chudai', 'sexual'),
  ('lund', 'lund', 'sexual'), ('muth mar', 'muth maar', 'sexual'), ('chuchi', 'chuchi', 'sexual'), ('gand mar', 'gaand maar', 'sexual'),
  ('cal girl', 'call girl', 'sexual'), ('bf video', 'bf video', 'sexual'), ('desi ms', 'desi mms', 'sexual'), ('viral ms', 'viral mms', 'sexual'),
  ('rape kar', 'rape kar', 'sexual'), ('rape you', 'rape you', 'sexual'), ('rape her', 'rape her', 'sexual'),
  ('rape karunga', 'rape karunga', 'sexual'), ('earn money online', 'earn money online', 'spam'),
  ('earn money from home', 'earn money from home', 'spam'), ('earn daily', 'earn daily', 'spam'), ('daily income', 'daily income', 'spam'),
  ('online earning', 'online earning', 'spam'), ('part time job', 'part time job', 'spam'), ('fri recharge', 'free recharge', 'spam'),
  ('fri folovers', 'free followers', 'spam'), ('fri diamonds', 'free diamonds', 'spam'), ('loan aproved', 'loan approved', 'spam'),
  ('instant loan', 'instant loan', 'spam'), ('join my telegram', 'join my telegram', 'spam'), ('join telegram', 'join telegram', 'spam'),
  ('telegram chanel', 'telegram channel', 'spam'), ('telegram pe ao', 'telegram pe aao', 'spam'), ('vhatsap karo', 'whatsapp karo', 'spam'),
  ('vhatsap number', 'whatsapp number', 'spam'), ('ghar baithe kamao', 'ghar baithe kamao', 'spam'),
  ('ghar baithe paise', 'ghar baithe paise', 'spam'), ('paise kamao', 'paise kamao', 'spam'), ('paisa kamao', 'paisa kamao', 'spam'),
  ('link in bio', 'link in bio', 'spam'), ('link in my bio', 'link in my bio', 'spam'), ('chek my bio', 'check my bio', 'spam'),
  ('bio me link', 'bio me link', 'spam'), ('bio mein link', 'bio mein link', 'spam'), ('link mere bio', 'link mere bio', 'spam'),
  ('profile me link', 'profile me link', 'spam'), ('profile mein link', 'profile mein link', 'spam'),
  ('subscribe my chanel', 'subscribe my channel', 'spam'), ('subscribe to my chanel', 'subscribe to my channel', 'spam'),
  ('mera chanel subscribe', 'mera channel subscribe', 'spam'), ('mere chanel ko subscribe', 'mere channel ko subscribe', 'spam'),
  ('folov for folov', 'follow for follow', 'spam'), ('folov bak', 'follow back', 'spam'), ('sub for sub', 'sub for sub', 'spam'),
  ('like for like', 'like for like', 'spam'), ('beting ap', 'betting app', 'spam'), ('sata matka', 'satta matka', 'spam'),
  ('sata king', 'satta king', 'spam'), ('vin cash', 'win cash', 'spam'), ('guarantid profit', 'guaranteed profit', 'spam'),
  ('double your money', 'double your money', 'spam'), ('paisa double', 'paisa double', 'spam'), ('investment plan', 'investment plan', 'spam'),
  ('bitcoin invest', 'bitcoin invest', 'spam'), ('crypto invest', 'crypto invest', 'spam'), ('kbc lotery', 'kbc lottery', 'spam'),
  ('lotery viner', 'lottery winner', 'spam'), ('luky drav viner', 'lucky draw winner', 'spam'), ('ful movie link', 'full movie link', 'spam'),
  ('adult group', 'adult group', 'spam'), ('child', 'child', 'child'), ('children', 'children', 'child'), ('kid', 'kid', 'child'),
  ('kids', 'kids', 'child'), ('minor', 'minor', 'child'), ('minors', 'minors', 'child'), ('underage', 'underage', 'child'),
  ('schul girl', 'school girl', 'child'), ('schulgirl', 'schoolgirl', 'child'), ('schul boy', 'school boy', 'child'),
  ('schul kid', 'school kid', 'child'), ('litle girl', 'little girl', 'child'), ('litle boy', 'little boy', 'child'), ('bachi', 'bachi', 'child'),
  ('bacha', 'bacha', 'child'), ('bache', 'bache', 'child'), ('bachon', 'bachon', 'child'), ('bachiyan', 'bachiyan', 'child'),
  ('bachiyon', 'bachiyon', 'child'), ('nabalig', 'nabalig', 'child'), ('nabaligh', 'nabaligh', 'child'), ('nabalik', 'नाबालिक', 'child'),
  ('kishori', 'kishori', 'child'), ('choti ladki', 'choti ladki', 'child'), ('chota ladka', 'chota ladka', 'child'), ('pretin', 'preteen', 'child'),
  ('todler', 'toddler', 'child'), ('loli', 'loli', 'child'), ('skul garl', 'स्कूल गर्ल', 'child'), ('skul ki ladaki', 'स्कूल की लड़की', 'child'),
  ('schul ki ladki', 'school ki ladki', 'child'), ('pagal', 'pagal', 'mild'), ('pagli', 'pagli', 'mild'), ('bevakuf', 'bewakoof', 'mild'),
  ('bevkuf', 'bevkuf', 'mild'), ('gadha', 'gadha', 'mild'), ('gadhe', 'gadhe', 'mild'), ('ulu', 'ullu', 'mild'),
  ('ulu ka patha', 'ullu ka pattha', 'mild'), ('nalayak', 'nalayak', 'mild'), ('badtamij', 'badtameez', 'mild'), ('badatamij', 'बदतमीज़', 'mild'),
  ('besharam', 'besharam', 'mild'), ('sala', 'saala', 'mild'), ('sale', 'saale', 'mild'), ('sali', 'saali', 'mild'), ('kamini', 'kamini', 'mild'),
  ('chamcha', 'chamcha', 'mild'), ('chup kar', 'chup kar', 'mild'), ('ghatiya', 'ghatiya', 'mild'), ('bakvas', 'bakwas', 'mild'),
  ('nautanki', 'nautanki', 'mild'), ('mar ja', 'mar ja', 'mild'), ('mar jao', 'mar jao', 'mild'), ('bhad mein ja', 'bhaad mein ja', 'mild'),
  ('dafa ho', 'dafa ho', 'mild'), ('teri ma ki', 'teri maa ki', 'mild'), ('chaka', 'chhakka', 'mild'), ('tharki', 'tharki', 'mild'),
  ('suar', 'suar', 'mild'), ('gobar', 'gobar', 'mild'), ('mc', 'mc', 'mild'), ('bc', 'bc', 'mild'), ('stupid', 'stupid', 'mild'),
  ('idiot', 'idiot', 'mild'), ('idiots', 'idiots', 'mild'), ('moron', 'moron', 'mild'), ('loser', 'loser', 'mild'), ('dumb', 'dumb', 'mild'),
  ('shut up', 'shut up', 'mild'), ('damn', 'damn', 'mild'), ('hel', 'hell', 'mild'), ('crap', 'crap', 'mild'), ('shit', 'shit', 'mild'),
  ('bulshit', 'bullshit', 'mild'), ('pis of', 'piss off', 'mild'), ('dik', 'dick', 'mild'), ('cok', 'cock', 'mild'), ('ugly', 'ugly', 'mild'),
  ('disgusting', 'disgusting', 'mild'), ('pathetic', 'pathetic', 'mild'), ('rape', 'rape', 'mild'), ('jihadi', 'jihadi', 'mild'),
  ('gavar', 'gawar', 'mild'), ('ganvar', 'गंवार', 'mild'), ('besura', 'besura', 'mild'), ('kuti', 'kutti', 'mild'), ('hijra', 'hijra', 'mild'),
  ('kami na', 'kami na', 'fine'), ('nude shade', 'nude shade', 'fine'), ('nude colour', 'nude colour', 'fine'), ('nude color', 'nude color', 'fine'),
  ('nude lipstik', 'nude lipstick', 'fine'), ('nude makeup', 'nude makeup', 'fine'), ('nude pink', 'nude pink', 'fine'),
  ('sex education', 'sex education', 'fine'), ('sex ratio', 'sex ratio', 'fine'), ('chut gai', 'छूट गई', 'fine'), ('chut gaya', 'छूट गया', 'fine'),
  ('chut gae', 'छूट गए', 'fine'), ('chut gayi', 'छूट गयी', 'fine'), ('chut gaye', 'छूट गये', 'fine'), ('chut jae', 'छूट जाए', 'fine'),
  ('chut jaye', 'छूट जाये', 'fine'), ('chut jaega', 'छूट जाएगा', 'fine'), ('chut jaegi', 'छूट जाएगी', 'fine'), ('chut jaenge', 'छूट जाएंगे', 'fine'),
  ('chut jata', 'छूट जाता', 'fine'), ('chut jati', 'छूट जाती', 'fine'), ('chut jate', 'छूट जाते', 'fine'), ('chut jana', 'छूट जाना', 'fine'),
  ('chut jane', 'छूट जाने', 'fine'), ('chut raha', 'छूट रहा', 'fine'), ('chut rahi', 'छूट रही', 'fine'), ('chut rahe', 'छूट रहे', 'fine'),
  ('chut na', 'छूट ना', 'fine'), ('chut hi', 'छूट ही', 'fine'), ('chut chuka', 'छूट चुका', 'fine'), ('chut chuki', 'छूट चुकी', 'fine'),
  ('chut chuke', 'छूट चुके', 'fine'), ('chut jayega', 'chhut jayega', 'fine'), ('chut jayegi', 'chhut jayegi', 'fine'),
  ('percent chut', 'percent छूट', 'fine'), ('chuti', 'chhutti', 'fine');
-- The age of a child, said in years.
insert into app.words (word, typed, category)
  select n || ' ' || x.word, n || ' ' || x.typed, 'child' from generate_series(1, 17) n,
    (values ('sal ki', 'saal ki'), ('sal ka', 'saal ka'), ('sal ke', 'saal ke'), ('year old', 'year old')) x (word, typed);
alter table app.words force row level security;
