// Which part of a drama's numbers a creator asks for (plan 07, VD-612, VD-613). Periods are fixed, so that no two of them can
// be taken from each other to name a few people. Strict: an unknown field is a fault.
import { z } from "zod";

/** A week by its Monday. */
const week = z.iso.date().refine((day) => new Date(day).getUTCDay() === 1);
export const WalkQuery = z.strictObject({ week: week.optional() });
export type WalkQuery = z.infer<typeof WalkQuery>;
export const InterestQuery = z.strictObject({ days: z.enum(["7", "28", "90"]).transform(Number) });
export type InterestQuery = z.infer<typeof InterestQuery>;
export const SourcesQuery = z.strictObject({
  week: week.optional(),
  episode: z
    .string()
    .regex(/^[1-9]\d{0,2}$/u)
    .transform(Number)
    .optional(),
});
export type SourcesQuery = z.infer<typeof SourcesQuery>;
