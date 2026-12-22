// What may be asked of the search (plan 07, VD-413, VD-417). The typed text is never refused: it is tidied, cut and searched.
import { z } from "zod";
import { GENRES, LANGUAGES } from "./drama";

const LETTERS = 100;
/** What stands in a text without being seen, and apostrophes: O'Brien is typed obrien. */
const UNSEEN = /[\u00AD\u200B-\u200F\u202A-\u202E\u2060-\u206F\uFEFF'‘’ʼ`]|[\uFE00-\uFE0F]/gu;
/** One form for every letter case, spacing and sign, so that they share one answer. A first @ asks for a handle. */
export function tidied(typed: string): string {
  const text = Array.from(typed.normalize("NFKC")).slice(0, LETTERS).join("").toLowerCase();
  const words = text.replace(UNSEEN, "").replaceAll(/[^\p{L}\p{M}\p{N}_@]+/gu, " ");
  return /^@?\w+$/u.test(words.trim()) ? words.trim() : words.replaceAll(/[ _@]+/gu, " ").trim();
}

type Filter = "language" | "genre" | "length" | "complete";
/** The filters that are on, as the words the search rows carry. */
export function filtersOf(asked: Partial<Record<Filter, unknown>>): string[] {
  const complete = asked.complete === true ? "complete" : null;
  const all = [asked.language, asked.genre, asked.length, complete];
  return all.filter((filter) => typeof filter === "string");
}

const flag = z
  .enum(["0", "1"])
  .default("0")
  .transform((value) => value === "1");
export const SearchQuery = z
  .strictObject({
    q: z.string().default("").transform(tidied),
    kind: z.enum(["all", "dramas", "channels"]).default("all"),
    language: z.enum(LANGUAGES).optional(),
    genre: z.enum(GENRES).optional(),
    length: z.enum(["short", "medium", "long"]).optional(),
    complete: flag,
    sort: z.enum(["best", "newest", "watched"]).default("best"),
    ua16: flag,
    /** Search the words as they are typed: nothing near them. */
    exact: flag,
    after: z
      .string()
      .regex(/^[\w-]{8}\.\d{1,2}\.\d{1,18}\.[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/u)
      .optional(),
  })
  // A channel has no language, genre or length.
  .refine((asked) => asked.kind !== "channels" || filtersOf(asked).length === 0, {
    path: ["kind"],
  });
export type SearchQuery = z.infer<typeof SearchQuery>;

/** One line without a control character or half a letter. */
const name = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(/^[^\p{Cc}\p{Cs}]*$/u);
const names = (most: number) =>
  z
    .array(name)
    .max(most)
    .refine((all) => new Set(all).size === all.length);
/** What else a creator calls a drama. */
export const NamesInput = z.strictObject({
  title: z.strictObject({ name, language: z.enum(LANGUAGES) }).nullable(),
  spellings: names(5),
  actors: names(10),
  story: names(5),
});
export type NamesInput = z.infer<typeof NamesInput>;

/** What people type for a genre and for a language. */
export const GENRE_WORDS: Readonly<Record<string, string>> = {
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
export const LANGUAGE_WORDS: Readonly<Record<string, string>> = {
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

/** The start of a word, for suggestions in the language of the viewer's feed. */
export const SuggestQuery = z.strictObject({
  q: z.string().default("").transform(tidied),
  language: z.enum(LANGUAGES),
});
export type SuggestQuery = z.infer<typeof SuggestQuery>;
export const TrendingQuery = z.strictObject({ language: z.enum(LANGUAGES) });

const YEAR_S = 31_536_000;
/** What a member typed, in the order he typed it; `ago` in seconds, so a phone's wrong clock does no harm. */
export const SearchesInput = z.strictObject({
  language: z.enum(LANGUAGES),
  searches: z
    .array(
      z.strictObject({
        word: z.string().max(200),
        ago: z.int().min(0).max(YEAR_S),
        /** Nothing was found for it. */
        empty: z.boolean(),
      }),
    )
    .min(1)
    .max(50),
});
export type SearchesInput = z.infer<typeof SearchesInput>;
/** One word, or everything of a time; `watched` clears the watch history of that time as well. */
export const ClearSearchesInput = z.union([
  z.strictObject({ word: z.string().max(200).transform(tidied) }),
  z.strictObject({ range: z.enum(["hour", "day", "all"]), watched: z.boolean().default(false) }),
]);
export type ClearSearchesInput = z.infer<typeof ClearSearchesInput>;
export const SearchSettingsInput = z
  .strictObject({
    paused: z.boolean().optional(),
    months: z
      .union([z.literal(3), z.literal(18), z.literal(36)])
      .nullable()
      .optional(),
  })
  .refine(({ paused, months }) => paused !== undefined || months !== undefined);
export type SearchSettingsInput = z.infer<typeof SearchSettingsInput>;
/** A word that staff take out of the suggestions and the trending words, and why, as the staff log keeps it. */
export const WordOutInput = z.strictObject({
  text: name,
  reason: z.enum(["private_person", "hurts", "misleads", "court_order"]),
});
