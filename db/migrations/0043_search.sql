-- VD-413 to VD-417 · Search: one Roman key for every script, one row for each public drama and channel, and the search itself.
-- Matching compares Roman letters only, so nothing here depends on the language setting of the database.
create extension if not exists pg_trgm with schema public;
create extension if not exists fuzzystrmatch with schema public;

-- The rule that makes a key, as data: this file and the API's suggestions (which read it once) follow the same steps in order.
-- letters: one letter for one letter, a letter without a partner goes. text: every such piece. pattern: every match.
-- beyond: only for a text with letters outside ASCII. Steps up to 19 make the plain form: what was typed, tidied.
create table app.key_steps (
  rule   integer not null check (rule > 0),
  step   integer not null check (step between 1 and 199),
  how    text not null check (how in ('letters', 'text', 'pattern')),
  beyond boolean not null,
  find   text not null,
  put    text not null,
  primary key (rule, step)
);
-- Words whose spelling does not say their sound, in key form on both sides: wife and वाइफ, kyu and क्यों.
create table app.key_words (
  rule integer not null check (rule > 0),
  word text not null,
  put  text not null,
  primary key (rule, word)
);
-- A new rule is a new number with its own steps and words. Rows made by the old one are found until the worker has rewritten them.
create function app.search_rule() returns integer language sql immutable parallel safe set search_path = '' as $$ select 1 $$;

insert into app.key_steps (rule, step, how, beyond, find, put)
select 1, step, how, beyond, find, put from (values
  (1, 'pattern', false, '[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufe00-\ufe0f\ufeff''‘’ʼ`]+', ''),  -- signs nobody sees, apostrophes
  (2, 'letters', true, 'ßøđłæœıيىكهة।॥॰،؟۔؛' || U&'\064B\064C\064D\064E\064F\0650\0651\0652', 'sodlaoiییکہہ       '),
  (3, 'text', true, 'ড' || U&'\09BC', 'র'), (4, 'text', true, 'ঢ' || U&'\09BC', 'র'), (5, 'text', true, 'য' || U&'\09BC', 'य'),
  (6, 'letters', true, 'ँऩऱऴ' || U&'\093C\09BC\0A3C\0ABC\0B3C\0CBC', 'ंनरळ'),                                  -- dots under letters
  (7, 'pattern', true, '[ङञणन]्(?=[क-भ])|म्(?=[प-भ])', 'ं'),                                               -- half letters: सिन्दूर, सिंदूर
  (9, 'pattern', false, '[^a-z0-9\u0370-\u1fff\u2c00-\u2fff\u3040-\ud7ff\uf900-\ufdff\ufe70-\ufefe]+', ' '),
  -- Letters of other alphabets that look like Roman ones, and pairs that sound like one.
  (20, 'letters', true, 'авекмнорстухіјѕԁαεικνορτυχ', 'abekmhopctyxijsdaeikvoptux'),
  (21, 'text', true, ' मां ', ' मा '), (22, 'text', true, 'ज्ञ', 'gय'), (23, 'text', true, 'ॐ', 'ओम'),
  (24, 'text', true, 'ক্ষ', 'খ'), (25, 'text', true, 'জ্ঞ', 'গ্य'), (26, 'text', true, '্য ', 'ো '), (27, 'text', true, '্য', '্य'),
  (28, 'text', true, 'ম্ব', 'mব'), (29, 'text', true, '্ব', '্व'), (30, 'text', true, 'ঙ্', 'n'), (31, 'text', true, 'ঙ', 'ng'), (32, 'text', true, 'ং', 'ng'),
  (33, 'text', true, 'જ્ઞ', 'gન'), (34, 'text', true, 'ଜ୍ଞ', 'gୟ'), (35, 'text', true, 'జ్ఞ', 'gన'), (36, 'text', true, 'ಜ್ಞ', 'gನ'),
  (37, 'text', true, 'ജ്ഞ', 'gന'), (38, 'text', true, 'ന്റ', 'nത'), (39, 'text', true, 'റ്റ', 'ത'), (40, 'text', true, 'ട്ട', 'ത'),
  (41, 'text', true, 'ണ്ട', 'nഡ'), (42, 'text', true, 'ങ്ങ', 'nഗ'), (43, 'text', true, 'ഞ്ഞ', 'ഞ'), (44, 'text', true, 'ഞ്', 'n'), (45, 'text', true, 'ഞ', 'nജ'),
  (46, 'pattern', true, '(?<=[\u0d05-\u0d4c])ട(?!്[^ ])', 'ഡ'), (47, 'text', true, '് ', 'ു '),
  -- Tamil writes one letter for k and g, t and d, p and b: soft between vowels and after n or m, hard when doubled.
  (50, 'text', true, 'ற்ற', 'tர'), (51, 'text', true, 'ன்ற', 'ndர'), (52, 'text', true, 'க்க', 'ക'), (53, 'text', true, 'ச்ச', 'ച'), (54, 'text', true, 'ட்ட', 'ത'),
  (55, 'text', true, 'த்த', 'ത'), (56, 'text', true, 'ப்ப', 'പ'), (57, 'text', true, 'ங்க', 'nഗ'), (58, 'text', true, 'ஞ்ச', 'nജ'), (59, 'text', true, 'ண்ட', 'nഡ'),
  (60, 'text', true, 'ந்த', 'nദ'), (61, 'text', true, 'ம்ப', 'mബ'), (62, 'text', true, 'ன்ப', 'nബ'),
  (63, 'pattern', true, '(?<=[\u0b85-\u0bcc\u0d05-\u0d4c])([கடதபச])(?!்)', '\1~'), (64, 'text', true, 'க~', 'ഗ'), (65, 'text', true, 'ட~', 'ഡ'),
  (66, 'text', true, 'த~', 'ദ'), (67, 'text', true, 'ப~', 'ബ'), (68, 'text', true, 'ச~', 'സ'), (69, 'text', true, 'ச', 'സ'),
  -- The vowel a consonant carries unwritten: o in Bengali, a in the south and in Odia, and in the north one that is often silent.
  (70, 'pattern', true, '([ক-হৰৱ])(?![া-্ৗ])', '\1ɔ'),
  (71, 'pattern', true, '([କ-ହୟୱக-ஹక-హಕ-ಹക-ഹ])(?![\u0b3e-\u0b4d\u0b57\u0bbe-\u0bcd\u0bd7\u0c3e-\u0c4d\u0cbe-\u0ccd\u0d3e-\u0d4d\u0d57])', '\1a'),
  (72, 'pattern', true, '([क-हਕ-ਹੜક-હ])(?![\u093e-\u094d\u0a3e-\u0a4d\u0abe-\u0acd])', '\1ə'),
  (74, 'text', true, 'R', 'ri'), (75, 'text', true, 'U', 'ru'), (76, 'pattern', true, 'M(?=[kgCjtdn])', 'n'), (77, 'text', true, 'M', 'm'),
  (78, 'pattern', true, '(?<= [bCdfghjklmnprstvy]|[bCdfghjklmnprstvy][yrvmn])ə(?= )', 'a'),                 -- सत्य satya, मित्र mitra
  (79, 'pattern', true, 'ə(?= )|(?<=[aeiouəɔ][bCdfghjklmnprstvy])ɔ(?= )', ''),                              -- घर ghar, মন mon
  (80, 'pattern', true, 'ə(?=[bCdfghjklmnprstvy]([bCdfghjklmnprstvy]| ))', 'a'),
  (81, 'pattern', true, '(?<=[aeiouəɔ][bCdfghjklmnprstvy])ə(?=([bCdfghjklmnprstvy]ə[bCdfghjklmnprstvy]ə)*[bCdfghjklmnprstvy][aeiou])', ''),  -- बदला badla
  (82, 'letters', true, 'əɔ', 'ao'),
  -- One way to write each sound in Roman letters: no h after a consonant, no long vowels, no doubles.
  (100, 'pattern', false, '([a-z])(?=[0-9])', '\1 '), (101, 'text', false, 'sch', 'sk'), (102, 'text', false, 'tch', 'C'), (103, 'text', false, 'cch', 'C'),
  (104, 'text', false, 'ch', 'C'), (105, 'text', false, 'zh', 'l'), (106, 'text', false, 'ck', 'k'), (107, 'text', false, 'ight', 'ait'), (108, 'text', false, 'ph', 'f'),
  (109, 'pattern', false, 'c(?=[eiy])', 's'), (110, 'letters', false, 'cqwz', 'kkvj'), (111, 'text', false, 'x', 'ks'),
  (112, 'pattern', false, '(?<=[bCdfgjklmnprstv])h+', ''), (113, 'text', false, 'aa', 'a'), (114, 'text', false, 'ee', 'i'), (115, 'text', false, 'oo', 'u'),
  (116, 'text', false, 'ea', 'i'), (117, 'text', false, 'ou', 'o'), (118, 'text', false, 'au', 'o'), (119, 'text', false, 'ei', 'e'), (120, 'text', false, 'ai', 'e'),
  (121, 'pattern', false, '([a-zC])\1+', '\1'), (122, 'pattern', false, '(?<=[aeiou])y(?=[ie])', ''), (123, 'pattern', false, 'y(?![aeiou])', 'i'),
  (124, 'pattern', false, 'iy?(?=a)', 'y'), (125, 'pattern', false, '[ae]i', 'e'), (126, 'pattern', false, 'eh(?=[bCdfgjklmnprstv])', 'ah'),
  (127, 'pattern', false, 'eh[ae](?=[bCdfgjklmnprstv])', 'aha'), (128, 'pattern', false, 'uv(?=a)', 'u'), (129, 'pattern', false, 'n(?=[pb])', 'm'),
  (130, 'pattern', false, '([a-zC])\1+', '\1'), (131, 'letters', false, 'C', 'c'), (132, 'text', false, 'en ', 'e ')
) as rows (step, how, beyond, find, put);

-- The nine Indian alphabets stand 128 places apart in the same order, so one list of letters serves all of them. What a
-- language says in its own way comes first in the step, and the first pair wins.
insert into app.key_steps (rule, step, how, beyond, find, put)
with pairs as (
  select left(p, 1) as letter, substr(p, 2) as sound, n from unnest(string_to_array('ंn ः अa आa इi ईi उu ऊu ऋR ऌl ऍe ऎe एe ऐe ऑo ऒo ओo औo '
    'कk खk गg घg ङn चC छC जj झj ञn टt ठt डd ढd णn तt थt दd धd नn ऩn पp फf बb भb मm यy रr ऱr लl ळl ऴl वv शs षs सs हh ऽ '
    'ाa िi ीi ुu ूu ृR ॄR ॅe ॆe ेe ैe ॉo ॊo ोo ौo ्', ' ')) with ordinality as t (p, n)
), everywhere as (
  select chr(ascii(letter) + 128 * block) as letter, sound, 128 * block + n as place from pairs, generate_series(0, 8) as block
), own as (
  select left(p, 1) as letter, substr(p, 2) as sound, n from unnest(string_to_array('অo যj ଯj ંn ऋR ਂn ੰn ੱ ੜd ৎt ৰr ৱv ୟy ୱv ଂn ంM ಂM ംM ஂM ஃ '
    'ૃU ઋU ୃU ଋU ృU ఋU ೃU ಋU ൺn ൻn ർr ൽl ൾl ൿk ৗ ൗo', ' ')) with ordinality as t (p, n)
), letters as (
  select letter, sound, place from everywhere union all select letter, sound, n - 1000 from own
)
select 1, 73, 'letters', true, string_agg(letter, '' order by sound = '', place), string_agg(sound, '' order by sound = '', place) from letters
union all
select 1, 8, 'letters', true, string_agg(chr(zero + digit), '' order by zero, digit), string_agg(digit::text, '' order by zero, digit)
from generate_series(0, 9) as digit, unnest(array[1632, 1776, 2406, 2534, 2662, 2790, 2918, 3046, 3174, 3302, 3430]) as zero;

create function app.search_sound(p_text text, p_rule integer, p_last integer default 199) returns text
language plpgsql stable parallel safe set search_path = '' as $$
declare
  v text := ' ' || normalize(regexp_replace(lower(normalize(p_text, NFKD) collate pg_catalog.pg_c_utf8), '[\u0300-\u036f]+', '', 'g'), NFC) || ' ';
  v_beyond boolean := v ~ '[^\u0001-\u007f]';
  s record;
begin
  for s in select k.how, k.find, k.put from app.key_steps k where k.rule = p_rule and k.step <= p_last and (v_beyond or not k.beyond) order by k.step loop
    v := case s.how when 'letters' then translate(v, s.find, s.put) when 'text' then replace(v, s.find, s.put)
      else regexp_replace(v, s.find, s.put, 'g') end;
  end loop;
  return btrim(regexp_replace(v, ' {2,}', ' ', 'g'));
end $$;
create function app.search_mapped(p_sound text, p_rule integer) returns text language sql stable parallel safe set search_path = '' as $$
  select coalesce(string_agg(coalesce(k.put, w.word), ' ' order by w.n), '')
  from unnest(string_to_array(p_sound, ' ')) with ordinality as w (word, n) left join app.key_words k on k.rule = p_rule and k.word = w.word $$;
create function app.search_key(p_text text) returns text language sql stable parallel safe set search_path = '' as $$
  select app.search_mapped(app.search_sound(p_text, app.search_rule()), app.search_rule()) $$;

-- How people write what Hindi letters say: the English words of drama titles, and the short Hindi words with many spellings.
insert into app.key_words (rule, word, put)
select distinct on (word) 1, word, put from (
  select n, app.search_sound(split_part(pair, '=', 1), 1) as word, app.search_sound(split_part(pair, '=', 2), 1) as put
  from regexp_split_to_table($words$
kyun=क्यों kyu=क्यों kyon=क्यों kyo=क्यों yeh=ये yah=ये woh=वो wo=वो voh=वो vah=वो nahin=नही nahi=नही nai=नई hoon=हू hun=हू haan=हा
jahaan=जहां kahaan=कहां tumhe=तुम्हें unhe=उन्हें inhe=इन्हें zyada=ज़्यादा jyada=ज़्यादा jada=ज़्यादा mohabbat=मोहब्बत muhabbat=मोहब्बत
bhaiya=भैया bhaiyya=भैया maiya=मैया gaon=गांव gaanv=गांव paon=पांव chhaon=छांव hum=हम intezaar=इंतज़ार intezar=इंतज़ार inteqam=इंतकाम intekam=इंतकाम bewafa=बेवफ़ा ajnabi=अजनबी aakhri=आखिरी
love=लव lover=लवर lovers=लवर्स loving=लविंग wife=वाइफ life=लाइफ boss=बॉस ceo=सीईओ billionaire=बिलियनेयर millionaire=मिलियनेयर
secret=सीक्रेट secrets=सीक्रेट्स marriage=मैरिज married=मैरिड marry=मैरी revenge=रिवेंज husband=हस्बैंड contract=कॉन्ट्रैक्ट heart=हार्ट
hearts=हार्ट्स baby=बेबी bride=ब्राइड groom=ग्रूम night=नाइट nights=नाइट्स time=टाइम game=गेम games=गेम्स queen=क्वीन king=किंग
prince=प्रिंस princess=प्रिंसेस doctor=डॉक्टर nurse=नर्स lawyer=लॉयर teacher=टीचर student=स्टूडेंट college=कॉलेज school=स्कूल hotel=होटल
office=ऑफिस police=पुलिस murder=मर्डर mystery=मिस्ट्री crime=क्राइम girl=गर्ल girls=गर्ल्स boy=बॉय boys=बॉयज़ girlfriend=गर्लफ्रेंड
boyfriend=बॉयफ्रेंड angel=एंजल devil=डेविल dark=डार्क light=लाइट fire=फायर ice=आइस rain=रेन star=स्टार superstar=सुपरस्टार hero=हीरो
heroine=हीरोइन villain=विलेन dream=ड्रीम dreams=ड्रीम्स destiny=डेस्टिनी fate=फेट forever=फॉरएवर first=फर्स्ट second=सेकंड last=लास्ट
one=वन two=टू three=थ्री hundred=हंड्रेड days=डेज़ day=डे back=बैक return=रिटर्न returns=रिटर्न्स reborn=रीबॉर्न twins=ट्विंस twin=ट्विन
daughter=डॉटर mother=मदर father=फादर sister=सिस्टर sisters=सिस्टर्स brother=ब्रदर brothers=ब्रदर्स family=फैमिली house=हाउस home=होम
friend=फ्रेंड friends=फ्रेंड्स enemy=एनिमी crush=क्रश kiss=किस romance=रोमांस romantic=रोमांटिक story=स्टोरी stories=स्टोरीज़ my=माय your=योर
his=हिज़ her=हर our=आवर the=द dangerous=डेंजरस danger=डेंजर perfect=परफेक्ट beautiful=ब्यूटीफुल beauty=ब्यूटी rich=रिच poor=पुअर fake=फेक real=रियल
hidden=हिडन identity=आइडेंटिटी heiress=एयरेस heir=एयर mafia=माफिया gangster=गैंगस्टर detective=डिटेक्टिव agent=एजेंट spy=स्पाई soldier=सोल्जर
army=आर्मी general=जनरल village=विलेज city=सिटी train=ट्रेन driver=ड्राइवर maid=मेड nanny=नैनी pregnant=प्रेग्नेंट divorce=डिवोर्स
divorced=डिवोर्स्ड engagement=एंगेजमेंट wedding=वेडिंग affair=अफेयर betrayal=बिट्रेयल betrayed=बिट्रेड trap=ट्रैप power=पावर money=मनी
gold=गोल्ड diamond=डायमंड black=ब्लैक white=व्हाइट red=रेड blue=ब्लू rose=रोज़ moon=मून sun=सन sky=स्काई wolf=वुल्फ werewolf=वेयरवुल्फ
alpha=अल्फा vampire=वैम्पायर magic=मैजिक witch=विच ghost=घोस्ट haunted=हॉन्टेड horror=हॉरर death=डेथ dead=डेड alive=अलाइव blood=ब्लड
alone=अलोन broken=ब्रोकन promise=प्रॉमिस truth=ट्रुथ lie=लाई lies=लाइज़ silent=साइलेंट silence=साइलेंस stranger=स्ट्रेंजर neighbour=नेबर
neighbor=नेबर roommate=रूममेट partner=पार्टनर business=बिज़नेस company=कंपनी manager=मैनेजर secretary=सेक्रेटरी assistant=असिस्टेंट
episode=एपिसोड part=पार्ट season=सीज़न chapter=चैप्टर new=न्यू old=ओल्ड young=यंग little=लिटिल big=बिग double=डबल single=सिंगल
delhi=दिल्ली mumbai=मुंबई punjab=पंजाब lucknow=लखनऊ jaipur=जयपुर kolkata=कोलकाता goa=गोवा london=लंदन india=इंडिया
action=एक्शन comedy=कॉमेडी thriller=थ्रिलर fantasy=फैंटेसी youth=यूथ history=हिस्ट्री drama=ड्रामा
music=म्यूज़िक dance=डांस singer=सिंगर artist=आर्टिस्ट model=मॉडल actor=एक्टर actress=एक्ट्रेस movie=मूवी
ghee=घी phone=फोन call=कॉल message=मैसेज letter=लेटर number=नंबर online=ऑनलाइन bus=बस taxi=टैक्सी bike=बाइक hospital=हॉस्पिटल
surrogate=सरोगेट adopted=अडॉप्टेड orphan=ऑर्फन child=चाइल्ड children=चिल्ड्रन woman=वुमन women=वीमेन man=मैन men=मेन lady=लेडी
mr=मिस्टर mister=मिस्टर mrs=मिसेज miss=मिस sir=सर madam=मैडम uncle=अंकल aunty=आंटी cousin=कज़न
$words$, '\s+') with ordinality as t (pair, n) where pair <> ''
) as said where word <> put and position(' ' in word || put) = 0 order by word, n;

-- What else a creator calls a drama, each in a fixed place, so no list outgrows its limit: a title in a second language, five
-- other spellings, ten lead actors, five story words. plain is the normal form the word filter reads, sent by the API.
create table app.search_names (
  drama_id uuid not null references app.dramas (id) on delete cascade,
  kind     text not null check (kind in ('title', 'spelling', 'actor', 'story')),
  place    integer not null,
  name     text not null check (char_length(name) between 1 and 120),
  language text check (language in ('hi', 'en', 'bn', 'te', 'mr', 'ta', 'ur', 'gu', 'kn', 'or', 'ml', 'pa', 'as', 'bho')),
  plain    text not null,
  held     boolean not null default false,                                 -- a blocked word: neither shown nor searched
  primary key (drama_id, kind, place),
  check (place between 1 and case kind when 'title' then 1 when 'actor' then 10 else 5 end),
  check ((kind = 'title') = (language is not null))
);
create function app.judge_name() returns trigger language plpgsql set search_path = '' as $$
begin new.held := app.held_word(new.plain, null) is not null; return new; end $$;
create trigger judge_name before insert or update on app.search_names for each row execute function app.judge_name();

-- One row for each public drama and channel, and none for anything else. words holds, beside the plain words: !the typed title,
-- =its key, +the key in one piece, ~the key of another name, *a word of the story, the actors or the channel, #a filter,
-- @a handle, ~@an old handle. The sort numbers: quality and watched are written by the worker, released is the clock in ms.
create table app.search_dramas (
  drama_id  uuid primary key references app.dramas (id) on delete cascade,
  rule      integer not null,
  sound     text not null,
  words     tsvector not null,
  adult     boolean not null,                                              -- UA16: only for who asks for it
  episodes  integer not null,
  length_ms bigint not null,
  released  bigint not null,
  quality   bigint not null default 0,
  watched   bigint not null default 0
);
create index search_dramas_words_idx on app.search_dramas using gin (words);
create index search_dramas_quality_idx on app.search_dramas (quality desc, drama_id);
create index search_dramas_watched_idx on app.search_dramas (watched desc, drama_id);
create index search_dramas_released_idx on app.search_dramas (released desc, drama_id);
create index search_dramas_rule_idx on app.search_dramas (rule);
create table app.search_channels (
  channel_id uuid primary key references app.channels (id) on delete cascade,
  rule       integer not null,
  words      tsvector not null,
  watched    bigint not null default 0
);
create index search_channels_words_idx on app.search_channels using gin (words);
create index search_channels_rule_idx on app.search_channels (rule);
-- Every word that ever stood in a name, to correct slips against. near holds the word and what is left of it with one letter
-- less, or two in a longer one: two words a slip apart share such a rest. A word is offered only while a public drama holds
-- it, which the search looks up at that moment.
create table app.search_words (
  word     text not null,
  spelling text not null,
  near     text[] not null,
  primary key (word, spelling)
);
create index search_words_near_idx on app.search_words using gin (near);
create index search_words_part_idx on app.search_words using gin (word public.gin_trgm_ops);

create function app.fewer(p_word text) returns text[] language sql immutable strict parallel safe set search_path = '' as $$
  with one as (select p_word as x union select overlay(p_word placing '' from n for 1) from generate_series(1, length(p_word)) n)
  select array_agg(x) from (select x from one union select overlay(x placing '' from n for 1) from one, generate_series(1, length(x)) n where length(p_word) between 5 and 12) t $$;
create function app.search_lexemes(p_rule integer, p_names text[], p_about text[]) returns text[]
language sql stable set search_path = '' as $$
  with names as (
    select n = 1 as title, app.search_sound(x, p_rule, 19) as plain, app.search_sound(x, p_rule) as sound from unnest(p_names) with ordinality as t (x, n)
  ), forms as (
    select title, plain, form from names, lateral (values (sound), (app.search_mapped(sound, p_rule))) f (form) where form <> ''
  ), about as (
    select form from unnest(p_about) x, app.search_sound(x, p_rule) as sound, lateral (values (sound), (app.search_mapped(sound, p_rule))) f (form) where form <> ''
  )
  select coalesce(array_agg(distinct lexeme), '{}') from (
    select '!' || plain from forms where title
    union all select case when title then '=' else '~' end || form from forms
    union all select '+' || replace(form, ' ', '') from forms where title
    union all select word from forms, unnest(string_to_array(form, ' ')) word
    union all select '*' || word from about, unnest(string_to_array(form, ' ')) word where length(word) > 1) l (lexeme)
$$;
create function app.learn_words(p_names text[]) returns void language sql set search_path = '' as $$
  with names as (
    select string_to_array(app.search_sound(x, app.search_rule()), ' ') as words, array_remove(regexp_split_to_array(lower(normalize(x, NFC) collate pg_catalog.pg_c_utf8),
      '[\s!-&(-/:-@\[-_{-~।॥،؟۔“”–—…]+'), '') as spellings from unnest(p_names) x)
  insert into app.search_words (word, spelling, near) select word, spelling, app.fewer(word) from (
    select distinct word, spelling from names, unnest(words, spellings) as t (word, spelling) where cardinality(words) = cardinality(spellings)) said
  where word ~ '^[^ 0-9]{2,40}$' and not exists (select from app.search_words w where (w.word, w.spelling) = (said.word, said.spelling))
  order by word, spelling on conflict do nothing $$;

-- Writes the rows of these dramas anew, or takes them out. Changes of one channel wait for each other, so the last one reads
-- what the others wrote.
create function app.search_write(p_dramas uuid[]) returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_rule constant integer := app.search_rule();
  v_written integer := 0;
  r record;
begin
  perform pg_advisory_xact_lock(channel) from (select distinct hashtextextended(channel_id::text, 43) as channel from app.dramas where id = any (p_dramas) order by 1) c;
  delete from app.search_dramas s where s.drama_id = any (p_dramas) and not exists (select from app.dramas d join app.channels c on c.id = d.channel_id and c.state = 'active'
    where d.id = s.drama_id and d.state = 'published' and not d.held and d.listed and d.rating is not null);
  for r in select d.id, d.title, d.synopsis, d.language, d.genres, d.rating, d.completed, d.published_at, c.name as channel, names.other, names.about, out.episodes, out.length_ms
      from app.dramas d join app.channels c on c.id = d.channel_id and c.state = 'active'
      cross join lateral (select array_agg(n.name order by n.kind, n.place) filter (where n.kind in ('title', 'spelling')) as other,
        array_agg(n.name order by n.kind, n.place) filter (where n.kind in ('actor', 'story')) as about from app.search_names n where n.drama_id = d.id and not n.held) names
      cross join lateral (select count(*)::int as episodes, coalesce(sum(m.duration_ms), 0)::bigint as length_ms
        from app.episodes e left join app.media_assets m on m.id = e.media_id where e.drama_id = d.id and e.state = 'published' and not e.held) out
      where d.id = any (p_dramas) and d.state = 'published' and not d.held and d.listed and d.rating is not null order by d.id loop
    insert into app.search_dramas as s (drama_id, rule, sound, words, adult, episodes, length_ms, released)
      values (r.id, v_rule, app.search_sound(r.title, v_rule), array_to_tsvector(app.search_lexemes(v_rule, r.title || r.other, array[r.synopsis, r.channel] || r.about)
          || array['#' || r.language, case when r.length_ms < 1800000 then '#short' when r.length_ms <= 5400000 then '#medium' else '#long' end]
          || array(select '#' || g from unnest(r.genres) g) || case when r.completed then array['#complete'] else '{}' end),
        r.rating = 'UA16', r.episodes, r.length_ms, extract(epoch from r.published_at) * 1000)
      on conflict (drama_id) do update set (rule, sound, words, adult, episodes, length_ms, released)
        = (excluded.rule, excluded.sound, excluded.words, excluded.adult, excluded.episodes, excluded.length_ms, excluded.released);
    perform app.learn_words(r.title || r.other || r.channel || r.about);
    v_written := v_written + 1;
  end loop;
  return v_written;
end $$;
create function app.search_write_channels(p_channels uuid[]) returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_rule constant integer := app.search_rule();
  v_written integer;
begin
  perform pg_advisory_xact_lock(channel) from (select hashtextextended(id::text, 43) as channel from unnest(p_channels) id order by 1) c;
  delete from app.search_channels s where s.channel_id = any (p_channels) and not exists (select from app.channels c where c.id = s.channel_id and c.state = 'active' and not c.held);
  insert into app.search_channels as s (channel_id, rule, words)
    select c.id, v_rule, array_to_tsvector(app.search_lexemes(v_rule, array[c.name], '{}')
      || array(select case when h.current then '@' else '~@' end || h.handle from app.handles h where h.channel_id = c.id))
    from app.channels c where c.id = any (p_channels) and c.state = 'active' and not c.held order by c.id
    on conflict (channel_id) do update set (rule, words) = (excluded.rule, excluded.words);
  get diagnostics v_written = row_count;
  return v_written;
end $$;

create function app.search_drama() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform app.search_write(array[new.id]); return null; end $$;
create trigger search_drama after insert on app.dramas for each row when (new.state = 'published') execute function app.search_drama();
create trigger search_drama_change after update on app.dramas for each row
  when (((old.state = 'published' and not old.held) or (new.state = 'published' and not new.held))
    and (old.title, old.synopsis, old.language, old.genres, old.rating, old.completed, old.listed, old.state, old.held, old.published_at)
      is distinct from (new.title, new.synopsis, new.language, new.genres, new.rating, new.completed, new.listed, new.state, new.held, new.published_at))
  execute function app.search_drama();
create function app.search_channel() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_channel uuid;
begin
  if tg_table_name = 'handles' then v_channel := new.channel_id; else v_channel := new.id; end if;
  perform app.search_write_channels(array[v_channel]);
  if tg_table_name = 'channels' and tg_op = 'UPDATE' then perform app.search_write(array(select d.id from app.dramas d where d.channel_id = v_channel)); end if;
  return null;
end $$;
create trigger search_channel after insert on app.channels for each row execute function app.search_channel();
create trigger search_channel_change after update on app.channels for each row
  when ((old.name, old.state, old.held) is distinct from (new.name, new.state, new.held)) execute function app.search_channel();
create trigger search_channel after insert or update of current on app.handles for each row execute function app.search_channel();
-- A release of a hundred episodes writes its drama once.
create function app.search_episodes() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.search_write(array(select distinct n.drama_id from new_rows n join old_rows o on o.id = n.id
    where (o.state, o.held, o.media_id) is distinct from (n.state, n.held, n.media_id) and 'published' in (o.state, n.state)));
  return null;
end $$;
create trigger search_episodes after update on app.episodes referencing old table as old_rows new table as new_rows for each statement execute function app.search_episodes();
create function app.search_file() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform app.search_write(array(select e.drama_id from app.episodes e where e.media_id = new.id and e.state = 'published'));
  return null;
end $$;
create trigger search_file after update on app.media_assets for each row
  when (new.kind = 'episode' and old.duration_ms is distinct from new.duration_ms) execute function app.search_file();
create function app.search_named() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform app.search_write(array(select distinct drama_id from changed)); return null; end $$;
create trigger search_named_add after insert on app.search_names referencing new table as changed for each statement execute function app.search_named();
create trigger search_named_change after update on app.search_names referencing new table as changed for each statement execute function app.search_named();
create trigger search_named_end after delete on app.search_names referencing old table as changed for each statement execute function app.search_named();

-- The search. Row security refuses an index to every operator that is not marked leakproof, and the text index has only such
-- ones, so the rows are closed to every login and read by the functions below. asked_by_api is settled while the query is
-- planned (immutable), so the policy that names it costs no index. What they return is a list of ids: the API reads the dramas
-- themselves again under its own rights, in the same statement.
create function app.asked_by_api() returns boolean language sql immutable parallel safe set search_path = '' as $$ select session_user = 'app_user' $$;
create function app.lexeme(p_word text, p_start boolean default false) returns tsquery language sql immutable strict parallel safe set search_path = '' as $$
  select ('''' || replace(replace(p_word, '\', '\\'), '''', '''''') || case when p_start then ''':*' else '''' end)::tsquery $$;

-- A word of a drama's names or of the texts around them. A key holds letters alone, so nothing in it needs a second quote mark.
create function app.anywhere(p_word text) returns tsquery language sql immutable strict parallel safe as $$
  select ('''' || p_word || ''' | ''*' || p_word || '''')::tsquery $$;

-- The best p_limit rows of one step after a place in it. A common word is met soon on the way down the order; a rarer one is
-- looked up, all its rows are ranked; and one too common to rank (over 3,000 rows) is met on the way down after all.
create function app.search_scan(p_want tsquery, p_not tsquery, p_sort text, p_adult boolean, p_rank bigint, p_id uuid, p_limit integer, p_common boolean)
returns table (drama_id uuid, rank bigint) language plpgsql stable set search_path = '' as $$
declare
  v_down constant text := format('select array_agg(y.drama_id), array_agg(y.rank) from (select x.drama_id, x.rank
      from (select s.drama_id, s.%1$I as rank, s.words, s.adult from app.search_dramas s where $4 is null or s.%1$I <= $4 order by s.%1$I desc, s.drama_id limit $7) x
      where ($1 is null or x.words @@ $1) and ($2 is null or not x.words @@ $2) and ($3 or not x.adult) and ($4 is null or x.rank < $4 or x.drama_id > $5)
      order by x.rank desc, x.drama_id limit $6) y', p_sort);
  v_found constant text := format('with hits as materialized (select s.drama_id, s.%1$I as rank, s.words, s.adult from app.search_dramas s where s.words @@ $1 limit 3001),
      best as (select h.drama_id, h.rank from hits h where ($2 is null or not h.words @@ $2) and ($3 or not h.adult)
        and ($4 is null or h.rank < $4 or (h.rank = $4 and h.drama_id > $5)) order by h.rank desc, h.drama_id limit $6)
      select (select array_agg(b.drama_id) from best b), (select array_agg(b.rank) from best b), (select count(*) from hits)', p_sort);
  v_ids uuid[]; v_ranks bigint[]; v_hits integer;
begin
  if p_common or p_want is null then
    execute v_down into v_ids, v_ranks using p_want, p_not, p_adult, p_rank, p_id, p_limit, case when p_want is not null then 1000 end;
    if p_want is null or cardinality(v_ids) = p_limit then return query select * from unnest(v_ids, v_ranks); return; end if;
  end if;
  execute v_found into v_ids, v_ranks, v_hits using p_want, p_not, p_adult, p_rank, p_id, p_limit;
  if v_hits > 3000 then execute v_down into v_ids, v_ranks using p_want, p_not, p_adult, p_rank, p_id, p_limit, null::integer; end if;
  return query select * from unnest(v_ids, v_ranks);
end $$;

-- What a typed word may have been: words at most p_most letters away (two swapped are one), or one it is a part of. The nearest
-- first, and only such as a public drama holds now. p_far looks among all words that are somewhat alike, which costs more;
-- p_title takes only words that are a whole title.
create function app.search_alternatives(p_word text, p_most integer, p_far boolean, p_title boolean) returns text[] language sql stable set search_path = '' as $$
  with swapped as (select array(select overlay(p_word placing reverse(substr(p_word, n, 2)) from n for 2) from generate_series(1, length(p_word) - 1) n) as words)
  select array(select word from (select word, greatest(min(far), 1) as far, abs(length(word) - length(p_word)) as longer from (
      select word, case when word = any ((select words from swapped)::text[]) then 1 else public.levenshtein(p_word, word) end as far from app.search_words where near && app.fewer(p_word)
      union all select word, public.levenshtein(p_word, word) from app.search_words where (p_far or length(p_word) > 12) and word operator(public.%) p_word
      union all select word, 0 from app.search_words where word like '%' || p_word || '%') w
      where word <> p_word and far <= p_most
      group by word order by 2, 3, 1 limit case when p_far then 200 else 40 end) nearest
    where exists (select from app.search_dramas s where s.words @@ (app.anywhere(word)))
    order by far, longer, word limit case when p_far then 60 else 12 end) $$;
create function app.search_known(p_word text) returns boolean language sql stable set search_path = '' as $$ select exists (select from app.search_words where word = p_word) $$;

-- The dramas for typed words some of which may be slips (p_slips, with the letters a correction should be spelled in): each may
-- be one of its alternatives, or two words in one, or one with the word after it. p_not leaves out what was found as typed.
-- Whole titles come with them, or a common word would hide the title that is nothing else. When that finds next to nothing,
-- the titles that hold all typed words but one and are much alike follow. A slip is one letter, and two in a longer word or
-- beside other words. The most alike stand first. With p_wide only titles
-- two letters away in all.
create function app.search_near(p_not tsquery, p_facets tsquery, p_adult boolean, p_wide boolean, p_rank bigint, p_id uuid, p_limit integer,
  p_sound text, p_words text[], p_slips text[], p_each tsquery[])
returns table (drama_id uuid, rank bigint, said text[]) language plpgsql stable set search_path = '' as $$
declare
  c_one constant bigint := 1000000000000;                                  -- likeness comes before quality in the rank
  v_far constant integer := case when length(p_sound) >= 6 then 3 else 2 end; -- two typed letters can be three of the key
  v_near tsquery; v_titles tsquery; v_less tsquery; v_all tsquery; v_other text[]; v_groups tsquery[] := '{}'; v_few tsquery[] := '{}'; v_said jsonb := '{}'; v_rows integer := 0; i integer; a text;
begin
  for i in 1 .. cardinality(p_words) loop
    v_groups[i] := p_each[i]; v_few[i] := p_each[i];
    if p_slips[i] is not null or (p_wide and p_words[i] ~ '^[^0-9]{3,}$') then
      v_other := app.search_alternatives(p_words[i], case when p_wide then v_far when length(p_words[i]) >= case when cardinality(p_words) = 1 then 8 else 5 end then 2 else 1 end,
        p_wide, p_wide and cardinality(p_words) = 1);
      v_said := v_said || jsonb_build_object(i::text, v_other);
      foreach a in array v_other loop
        v_groups[i] := v_groups[i] || app.anywhere(a);
        if a = any (v_other[:5]) then v_few[i] := v_groups[i]; end if;
        v_all := app.lexeme('=' || btrim(replace(' ' || p_sound || ' ', ' ' || p_words[i] || ' ', ' ' || a || ' ')));
        v_titles := coalesce(v_titles || v_all, v_all);
      end loop;
      select v_groups[i] || (app.lexeme(left(p_words[i], n)) && app.lexeme(substr(p_words[i], n + 1))) into v_all from generate_series(2, length(p_words[i]) - 2) n
        where app.search_known(left(p_words[i], n)) and app.search_known(substr(p_words[i], n + 1)) order by abs(length(p_words[i]) - 2 * n) limit 1;
      if found then v_groups[i] := v_all; end if;
    end if;
    v_near := coalesce(v_near && v_groups[i], v_groups[i]);
  end loop;
  for i in 1 .. cardinality(p_words) - 1 loop
    if app.search_known(p_words[i] || p_words[i + 1]) then
      v_all := app.lexeme(p_words[i] || p_words[i + 1]);
      for n in 1 .. cardinality(p_words) loop if n not in (i, i + 1) then v_all := v_all && v_groups[n]; end if; end loop;
      v_near := v_near || v_all;
    end if;
  end loop;
  for pass in 1 .. 2 loop
    if pass = 2 then
      exit when p_wide or v_rows >= 3 or p_rank >= 1000 * c_one;
      for i in 1 .. cardinality(p_words) loop
        v_all := null;
        for n in 1 .. cardinality(p_words) loop if n <> i then v_all := coalesce(v_all && v_few[n], v_few[n]); end if; end loop;
        v_less := coalesce(v_less || v_all, v_all);
      end loop;
      v_all := p_not || v_near; v_titles := null; v_near := v_less;
    else v_all := p_not; end if;
    return query with hits as materialized (
        (select s.drama_id, s.words, s.sound, s.quality from app.search_dramas s
          where s.words @@ (case when p_facets is null then v_titles else v_titles && p_facets end) and not s.words @@ v_all and (p_adult or not s.adult) limit 200)
        union (select s.drama_id, s.words, s.sound, s.quality from app.search_dramas s
          where s.words @@ (case when p_facets is null then v_near else v_near && p_facets end) and not s.words @@ v_all and (p_adult or not s.adult) limit 1000)
      ), alike as (
        select h.drama_id, h.words, case when p_wide then 9 - public.levenshtein(left(h.sound, 255), left(p_sound, 255)) else (public.similarity(h.sound, p_sound) * 1000)::integer end as alike,
          least(h.quality, c_one - 1) as quality from hits h
      ), ranked as (
        select l.drama_id, l.words, (case when p_wide or pass = 2 then 0 else 1000 end + l.alike) * c_one + l.quality as rank from alike l
        where l.alike >= case when p_wide then 9 - v_far when pass = 2 then 500 else 0 end)
      select r.drama_id, r.rank, array(select (select w.spelling from jsonb_array_elements_text(v_said -> n::text) with ordinality o (word, place) join app.search_words w on w.word = o.word
          where not r.words @@ p_each[n] and r.words @@ app.anywhere(o.word) order by o.place, w.spelling ~ ('^' || p_slips[n]) desc, w.spelling limit 1)
          from generate_subscripts(p_words, 1) n order by n)
      from ranked r where p_rank is null or r.rank < p_rank or (r.rank = p_rank and r.drama_id > p_id) order by r.rank desc, r.drama_id limit p_limit - v_rows;
    get diagnostics v_rows = row_count;
  end loop;
end $$;

-- One search. p_steps are the ways to match, the closest first, and a drama stands in the first it fits; with no text there is
-- one step, null. Up to 1,000 hits are looked up once and ranked; for more, each step is read by itself until the page is full.
-- Near words are the step after the last, and are asked only when fewer than five dramas hold what was typed. When there is
-- nothing at all, one title further away comes as the step after that one.
create function app.search_find(p_steps tsquery[], p_facets tsquery, p_sort text, p_adult boolean, p_step integer, p_rank bigint, p_id uuid, p_limit integer,
  p_sound text default '', p_words text[] default '{}', p_slips text[] default '{}', p_each tsquery[] default '{}')
returns table (drama_id uuid, step integer, rank bigint, said text[], episodes integer, length_ms bigint) language plpgsql stable security definer rows 21
set search_path = '' set enable_seqscan = off set jit = off set pg_trgm.similarity_threshold = 0.25 as $$
declare
  v_last constant integer := cardinality(p_steps);
  v_any tsquery; v_want tsquery; v_not tsquery; v_ids uuid[] := '{}'; v_steps integer[] := '{}'; v_ranks bigint[] := '{}'; v_more uuid[]; v_more_ranks bigint[]; v_hits integer := 1001; i integer;
begin
  select string_agg('(' || q::text || ')', ' | ')::tsquery into v_any from unnest(p_steps) q;
  if v_any is not null and p_step <= v_last then
    v_want := case when p_facets is null then v_any else v_any && p_facets end;
    with hits as materialized (
      select s.drama_id, s.words, s.adult, case p_sort when 'quality' then s.quality when 'released' then s.released else s.watched end as rank
      from app.search_dramas s where s.words @@ v_want limit 1001
    ), placed as materialized (
      select h.drama_id, h.rank, (select min(n) from generate_subscripts(p_steps, 1) n where h.words @@ p_steps[n]) as step
      from hits h where (p_adult or not h.adult) and (select count(*) from hits) <= 1000
    ), best as (
      select p.drama_id, p.step, p.rank from placed p where p.step > p_step or (p.step = p_step and (p.rank < p_rank or (p.rank = p_rank and p.drama_id > p_id)))
      order by p.step, p.rank desc, p.drama_id limit p_limit)
    select (select count(*) from hits), coalesce(array_agg(b.drama_id), '{}'), coalesce(array_agg(b.step), '{}'), coalesce(array_agg(b.rank), '{}') into v_hits, v_ids, v_steps, v_ranks from best b;
  end if;
  if v_hits > 1000 then
    for i in 1 .. v_last loop
      if i >= p_step then
        select coalesce(array_agg(s.drama_id), '{}'), coalesce(array_agg(s.rank), '{}') into v_more, v_more_ranks
          from app.search_scan(case when p_steps[i] is null then p_facets when p_facets is null then p_steps[i] else p_steps[i] && p_facets end, v_not, p_sort, p_adult,
            case when i = p_step then p_rank end, case when i = p_step then p_id end, p_limit - cardinality(v_ids), i >= 4 or p_sort <> 'quality' or p_steps[i] is null) s;
        v_ids := v_ids || v_more; v_ranks := v_ranks || v_more_ranks; v_steps := v_steps || array_fill(i, array[cardinality(v_more)]);
        exit when cardinality(v_ids) >= p_limit;
      end if;
      v_not := coalesce(v_not || p_steps[i], p_steps[i]);
    end loop;
  end if;
  return query select d.drama_id, f.step, f.rank, null::text[], d.episodes, d.length_ms from unnest(v_ids, v_steps, v_ranks) with ordinality f (id, step, rank, place)
    join app.search_dramas d on d.drama_id = f.id order by f.place;
  -- A text that is a whole name of a drama is no slip: only the last four steps ask for a start or for words of it.
  if cardinality(p_slips) = 0 or (p_step between 1 and v_last) or cardinality(v_ids) >= 5 or v_steps[1] <= v_last - 4 then return; end if;
  return query select d.drama_id, v_last + 1, n.rank, n.said, d.episodes, d.length_ms
    from app.search_near(v_any, p_facets, p_adult, false, p_rank, p_id, p_limit - cardinality(v_ids), p_sound, p_words, p_slips, p_each) with ordinality n (id, rank, said, place)
    join app.search_dramas d on d.drama_id = n.id order by n.place;
  if found or cardinality(v_ids) > 0 or p_step > 0 then return; end if;
  return query select d.drama_id, v_last + 2, n.rank, n.said, d.episodes, d.length_ms
    from app.search_near(v_any, p_facets, p_adult, true, null, null, 1, p_sound, p_words, p_slips, p_each) n join app.search_dramas d on d.drama_id = n.drama_id;
end $$;
-- How many dramas a search would find, counted up to 10,000.
create function app.search_count(p_want tsquery, p_adult boolean) returns integer language sql stable security definer set search_path = '' set enable_seqscan = off set jit = off as $$
  select count(*)::int from (select from app.search_dramas s where (p_want is null or s.words @@ p_want) and (p_adult or not s.adult) limit 10000) x $$;

create function app.search_find_channels(p_steps tsquery[], p_step integer, p_rank bigint, p_id uuid, p_limit integer)
returns table (channel_id uuid, step integer, rank bigint) language sql stable security definer rows 3 set search_path = '' set enable_seqscan = off set jit = off as $$
  select s.channel_id, s.step, s.watched from (
    select c.channel_id, c.watched, (select min(n) from generate_subscripts(p_steps, 1) n where c.words @@ p_steps[n]) as step
    from app.search_channels c where c.words @@ (select string_agg('(' || q::text || ')', ' | ')::tsquery from unnest(p_steps) q)) s
  where p_step is null or s.step > p_step or (s.step = p_step and (s.watched < p_rank or (s.watched = p_rank and s.channel_id > p_id)))
  order by s.step, s.watched desc, s.channel_id limit p_limit $$;

alter table app.key_steps       enable row level security; alter table app.key_steps       force row level security;
alter table app.key_words       enable row level security; alter table app.key_words       force row level security;
alter table app.search_names    enable row level security; alter table app.search_names    force row level security;
alter table app.search_dramas   enable row level security; alter table app.search_dramas   force row level security;
alter table app.search_channels enable row level security; alter table app.search_channels force row level security;
alter table app.search_words    enable row level security; alter table app.search_words    force row level security;
create policy key_steps_read on app.key_steps for select to app_user, app_worker, owner_migrator using (rule > 0);
create policy key_words_read on app.key_words for select to app_user, app_worker, owner_migrator using (rule > 0);
create policy names_owner  on app.search_names for all to app_user using (app.edits_drama(drama_id)) with check (app.edits_drama(drama_id));
create policy names_public on app.search_names for select to app_user using (not held and exists (select from app.dramas d where d.id = drama_id));
create policy names_worker on app.search_names for select to app_worker using ((select app.worker_id()) is not null);
create policy names_search on app.search_names for select to owner_migrator using (pg_trigger_depth() > 0 or session_user = 'app_worker');
-- Written in a trigger or by the worker's jobs, asked by the API.
create policy dramas_write   on app.search_dramas   for all to owner_migrator using (pg_trigger_depth() > 0 or session_user = 'app_worker') with check (pg_trigger_depth() > 0 or session_user = 'app_worker');
create policy channels_write on app.search_channels for all to owner_migrator using (pg_trigger_depth() > 0 or session_user = 'app_worker') with check (pg_trigger_depth() > 0 or session_user = 'app_worker');
create policy words_write    on app.search_words    for all to owner_migrator using (pg_trigger_depth() > 0 or session_user = 'app_worker') with check (pg_trigger_depth() > 0 or session_user = 'app_worker');
create policy dramas_ask     on app.search_dramas   for select to owner_migrator using (app.asked_by_api());
create policy channels_ask   on app.search_channels for select to owner_migrator using (app.asked_by_api());
create policy words_ask      on app.search_words    for select to owner_migrator using (app.asked_by_api());
create policy dramas_worker   on app.search_dramas   for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy channels_worker on app.search_channels for all to app_worker using ((select app.worker_id()) is not null) with check ((select app.worker_id()) is not null);
create policy words_worker    on app.search_words    for select to app_worker using ((select app.worker_id()) is not null);
create policy dramas_searched   on app.dramas       for select to owner_migrator using (pg_trigger_depth() > 0 or session_user = 'app_worker');
create policy episodes_searched on app.episodes     for select to owner_migrator using (pg_trigger_depth() > 0 or session_user = 'app_worker');
create policy channels_searched on app.channels     for select to owner_migrator using (pg_trigger_depth() > 0 or session_user = 'app_worker');
create policy handles_searched  on app.handles      for select to owner_migrator using (pg_trigger_depth() > 0 or session_user = 'app_worker');
create policy files_searched    on app.media_assets for select to owner_migrator using (pg_trigger_depth() > 0 or session_user = 'app_worker');
grant select on app.key_steps, app.key_words to app_user, app_worker;
grant select, delete, insert (drama_id, kind, place, name, language, plain) on app.search_names to app_user;
grant select on app.search_names, app.search_words to app_worker;
grant select, update (quality, watched) on app.search_dramas to app_worker;
grant select, update (watched) on app.search_channels to app_worker;
revoke all on function app.search_rule(), app.search_sound(text, integer, integer), app.search_mapped(text, integer), app.search_key(text), app.judge_name(), app.fewer(text),
  app.search_lexemes(integer, text[], text[]), app.learn_words(text[]), app.search_write(uuid[]), app.search_write_channels(uuid[]), app.search_drama(), app.search_channel(),
  app.search_episodes(), app.search_file(), app.search_named(), app.asked_by_api(), app.lexeme(text, boolean), app.anywhere(text), app.search_alternatives(text, integer, boolean, boolean), app.search_known(text),
  app.search_near(tsquery, tsquery, boolean, boolean, bigint, uuid, integer, text, text[], text[], tsquery[]), app.search_count(tsquery, boolean),
  app.search_scan(tsquery, tsquery, text, boolean, bigint, uuid, integer, boolean),
  app.search_find(tsquery[], tsquery, text, boolean, integer, bigint, uuid, integer, text, text[], text[], tsquery[]), app.search_find_channels(tsquery[], integer, bigint, uuid, integer) from public;
grant execute on function app.search_rule(), app.search_sound(text, integer, integer), app.search_mapped(text, integer), app.search_key(text) to app_user, app_worker;
grant execute on function app.search_find(tsquery[], tsquery, text, boolean, integer, bigint, uuid, integer, text, text[], text[], tsquery[]), app.search_find_channels(tsquery[], integer, bigint, uuid, integer), app.search_count(tsquery, boolean) to app_user;
grant execute on function app.search_write(uuid[]), app.search_write_channels(uuid[]) to app_worker;
