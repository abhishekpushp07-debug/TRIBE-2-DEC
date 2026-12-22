// What a reader may ask of the feed (plan 07, VD-401). Strict: every word is known before a store or the database is asked.
import { z } from "zod";
import { GENRES, LANGUAGES } from "./drama";

const number = (digits: number) =>
  z
    .string()
    .regex(new RegExp(`^[1-9]\\d{0,${digits - 1}}$`, "u"))
    .transform(Number);
/** A list holds at most 1,000 dramas, 20 to a page. */
const PAGES = 50;

export const FEED_LISTS = ["feed", "trending", "fresh", "complete", "trial", "ua16"];
const BY_GENRE = new Set(["feed", "trending"]);
export const FeedQuery = z
  .strictObject({
    language: z.enum(LANGUAGES),
    list: z.enum(FEED_LISTS).default("feed"),
    genre: z.enum(GENRES).optional(),
    version: number(9).optional(),
    page: number(2)
      .refine((page) => page <= PAGES)
      .default(1),
  })
  .refine(({ list, genre }) => genre === undefined || BY_GENRE.has(list), { path: ["genre"] })
  // A later page belongs to a version, or a viewer would jump to another list between two pages.
  .refine(({ page, version }) => page === 1 || version !== undefined, { path: ["version"] });
export type FeedQuery = z.infer<typeof FeedQuery>;
