// Inputs of the social lane (plan 07, phase 5). Strict: an unknown member is a validation failure.
import { z } from "zod";

/** The bell of a follow; leaving it out keeps the choice as it was. */
export const AlertChoice = z
  .object({ alerts: z.enum(["all", "some", "none"]).optional() })
  .strict();

const id = z.uuid().toLowerCase();
// PostgreSQL text cannot hold NUL, and a lone surrogate is not text.
const line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^\P{Cs}*$/u)
    .refine((value) => !value.includes("\0"));

/** Where an item goes: behind another one, or on top with null. */
export const PlaceInput = z.object({ after: id.nullable() }).strict();
/** Adding to a playlist without a place puts the drama at the end. */
export const ItemInput = z.object({ after: id.nullable().optional() }).strict();
export const PlaylistInput = z
  .object({ title: line(100), visibility: z.enum(["public", "unlisted", "private"]) })
  .strict();
