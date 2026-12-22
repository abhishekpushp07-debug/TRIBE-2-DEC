// Home, and the shelf the house picks (plan 07, VD-411, VD-412).
import { z } from "zod";
import { LANGUAGES } from "./drama";

export const HomeQuery = z.strictObject({ language: z.enum(LANGUAGES) });
export const PicksLanguage = z.enum(LANGUAGES);
const time = z.iso.datetime({ offset: true });
const Pick = z
  .strictObject({ drama_id: z.uuid(), starts_at: time, ends_at: time })
  .refine(({ starts_at, ends_at }) => Date.parse(ends_at) > Date.parse(starts_at), {
    path: ["ends_at"],
  });
/** The whole shelf, the first pick first. */
export const PicksInput = z.strictObject({
  picks: z
    .array(Pick)
    .max(20)
    .refine((picks) => new Set(picks.map((pick) => pick.drama_id)).size === picks.length),
});
