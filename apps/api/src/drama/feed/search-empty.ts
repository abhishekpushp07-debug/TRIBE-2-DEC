// VD-417.04, VD-417.09 to VD-417.11 (plan 07): what an answer without a result offers: the title that was perhaps meant, the
// filter to take off with the number of dramas that shows, and dramas to start now. Those follow a genre or language word of
// the search, else its script; a phone that knows its viewer's language better has its feed at hand.
import { type SearchQuery, filtersOf } from "@tribe/validators";
import { db } from "../../db";
import type { Asked } from "./search-ask";
import { type KeyRule, keyRules } from "./search-key";
import { type Card, SIZE, SIZES, cards, shown } from "./search-list";

type Nullable<T> = T | null;
/** Three are shown; the phone leaves out what its viewer has hidden or finished. */
const OFFERED = 9;
const ENOUGH = 3;

/**
 * $1 and $2 the filters by name and the search without each, $3 the wishes for a list as [language, genre], the best first,
 * $4 whether UA16 is asked for. A list too short for three cards gives way to the next.
 */
const EMPTY = `
  with wish as (
    select w ->> 0 as language, w ->> 1 as genre, ids from json_array_elements($3) with ordinality as wishes (w, place)
    cross join lateral (select array(select e.id
      from (select l.dramas from app.feed_lists l where l.kind = 'feed' and l.language = w ->> 0 and l.genre = w ->> 1 order by l.version desc limit 1) newest
      cross join lateral unnest(newest.dramas[1:60]) with ordinality as spot (id, n)
      join app.eligible_dramas e on e.id = spot.id and e.rating <> 'UA16' order by spot.n limit ${OFFERED}) as ids) found
    order by cardinality(ids) >= ${ENOUGH} desc, place limit 1)
  select wish.language, wish.genre, ${cards(
    `unnest(wish.ids) with ordinality as spot (id, n) join app.eligible_dramas e on e.id = spot.id ${SIZE}`,
    "spot.n",
    SIZES,
  )} as dramas, (
    select json_agg(json_build_object('filter', f.name, 'dramas', app.search_count(nullif(f.want, '')::tsquery, $4)))
    from unnest($1::text[], $2::text[]) as f (name, want)) as without
  from wish`;
interface Empty {
  language: string;
  genre: string;
  dramas: Card[];
  without: Nullable<{ filter: string; dramas: number }[]>;
}

const GENRE_WORDS: Readonly<Record<string, string>> = {
  romance: "romance romantic love pyaar ishq mohabbat प्यार इश्क़ मोहब्बत",
  family: "family parivar ghar rishte परिवार घर रिश्ते",
  revenge: "revenge badla inteqam बदला इंतकाम",
  thriller: "thriller suspense थ्रिलर सस्पेंस",
  crime: "crime apradh murder क्राइम अपराध",
  mystery: "mystery rahasya raaz मिस्ट्री रहस्य राज़",
  comedy: "comedy funny mazedar कॉमेडी मज़ेदार",
  horror: "horror bhoot darawani हॉरर भूत डरावनी",
  fantasy: "fantasy jadu फैंटेसी जादू",
  action: "action एक्शन",
  youth: "youth college school यूथ कॉलेज स्कूल",
  history: "history itihas हिस्ट्री इतिहास",
  devotional: "devotional bhakti भक्ति",
  social: "social samaj समाज",
};
const LANGUAGE_WORDS: Readonly<Record<string, string>> = {
  hi: "hindi हिंदी",
  en: "english इंग्लिश अंग्रेज़ी",
  bn: "bengali bangla बंगाली বাংলা",
  te: "telugu तेलुगु తెలుగు",
  mr: "marathi मराठी",
  ta: "tamil तमिल தமிழ்",
  ur: "urdu उर्दू اردو",
  gu: "gujarati गुजराती ગુજરાતી",
  kn: "kannada कन्नड़ ಕನ್ನಡ",
  or: "odia oriya ओड़िया ଓଡ଼ିଆ",
  ml: "malayalam मलयालम മലയാളം",
  pa: "punjabi पंजाबी ਪੰਜਾਬੀ",
  as: "assamese असमिया অসমীয়া",
  bho: "bhojpuri भोजपुरी",
};
const SCRIPTS: readonly (readonly [string, RegExp])[] = [
  ["bn", /\p{Script=Bengali}/u],
  ["te", /\p{Script=Telugu}/u],
  ["ta", /\p{Script=Tamil}/u],
  ["ur", /\p{Script=Arabic}/u],
  ["gu", /\p{Script=Gujarati}/u],
  ["kn", /\p{Script=Kannada}/u],
  ["or", /\p{Script=Oriya}/u],
  ["ml", /\p{Script=Malayalam}/u],
  ["pa", /\p{Script=Gurmukhi}/u],
];
type Words = Readonly<Record<string, string>>;
/** The name in the list one of whose words was typed. */
function meant(rule: KeyRule | undefined, text: string, list: Words): string | undefined {
  if (!rule) return undefined;
  const typed = new Set(rule.key(text).split(" "));
  const has = (words: string) => words.split(" ").some((word) => typed.has(rule.key(word)));
  return Object.keys(list).find((name) => has(list[name] ?? ""));
}
function wishes(rule: KeyRule | undefined, { q, language, genre }: SearchQuery): string[][] {
  const script = SCRIPTS.find(([, letters]) => letters.test(q))?.[0] ?? "hi";
  const spoken = language ?? meant(rule, q, LANGUAGE_WORDS) ?? script;
  const wanted = genre ?? meant(rule, q, GENRE_WORDS) ?? "";
  return [
    [spoken, wanted],
    [spoken, ""],
    ["hi", wanted],
    ["hi", ""],
  ];
}

const FILTERS = ["language", "genre", "length", "complete"] as const;
/** The filters that are on, and the search without each of them. */
function lighter(asked: SearchQuery, steps: readonly string[]): [string[], string[]] {
  if (steps.length === 0) return [[], []];
  const text = steps[0] === "" ? [] : [`(${steps.join(" | ")})`];
  const on = FILTERS.filter((name) => filtersOf({ [name]: asked[name] }).length > 0);
  const without = on.map((name) => {
    const others = filtersOf({ ...asked, [name]: null }).map((filter) => `'#${filter}'`);
    return [...text, ...others].join(" & ");
  });
  return [on, without];
}
/** The filter whose end shows the most dramas. */
function heaviest(counted: Empty["without"]): Nullable<object> {
  const [most] = (counted ?? []).toSorted((a, b) => b.dramas - a.dramas);
  return most && most.dramas > 0 ? most : null;
}

const NOTHING_YET: Empty = { language: "hi", genre: "", dramas: [], without: null };
export async function offer(
  asked: SearchQuery,
  { steps }: Asked,
  maybe: Nullable<string>,
): Promise<object> {
  const [rule] = await keyRules();
  const lists = JSON.stringify(wishes(rule, asked));
  const values = [...lighter(asked, steps), lists, asked.ua16];
  const { rows } = await db().query<Empty>(EMPTY, values);
  const { language, genre, dramas, without } = rows[0] ?? NOTHING_YET;
  return {
    maybe,
    without: heaviest(without),
    instead: { language, genre: genre === "" ? null : genre, dramas: dramas.map(shown) },
  };
}
