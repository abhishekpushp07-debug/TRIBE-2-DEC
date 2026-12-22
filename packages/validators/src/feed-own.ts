// What a viewer may tell his own feed (plan 07, VD-405, VD-407, VD-422). Strict, like FeedQuery.
import { z } from "zod";
import { GENRES, LANGUAGES } from "./drama";

const few = (words: readonly string[]) =>
  z
    .array(z.enum(words))
    .max(5)
    .refine((all) => new Set(all).size === all.length);

export const OwnFeedQuery = z.strictObject({ language: z.enum(LANGUAGES) });
export const HIDE_REASONS = ["seen", "kind", "language", "quality"];
export const HideInput = z.strictObject({ reason: z.enum(HIDE_REASONS).optional() });
export const ChoicesInput = z.strictObject({
  languages: few(LANGUAGES),
  genres: few(GENRES),
  chosen_at: z.iso.datetime({ offset: true }),
});
