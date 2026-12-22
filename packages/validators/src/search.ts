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
